import { createContext, useContext } from 'react'

export type Effect = 'correct' | 'try-again' | 'unlock' | 'badge' | 'hint' | 'click'

export type SoundApi = {
  on: boolean
  setOn(on: boolean): void
  /** Separate switches; each matters only while `on` is true. */
  musicOn: boolean
  effectsOn: boolean
  setMusicOn(on: boolean): void
  setEffectsOn(on: boolean): void
  /** The browser refused to start the music by itself: it waits for the visitor's first press. */
  waiting: boolean
  music: number
  effects: number
  setMusic(v: number): void
  setEffects(v: number): void
  play(effect: Effect): void
  /** Silences the music while something else, such as a video, has the floor. Pair true with false. */
  hold(on: boolean): void
}

/** Inert fallback so components render (off, silent) outside a SoundProvider. */
const INERT: SoundApi = {
  on: false,
  setOn() {},
  musicOn: true,
  effectsOn: true,
  setMusicOn() {},
  setEffectsOn() {},
  waiting: false,
  music: 0.4,
  effects: 0.6,
  setMusic() {},
  setEffects() {},
  play() {},
  hold() {},
}

export const SoundContext = createContext<SoundApi>(INERT)

export function useSound(): SoundApi {
  return useContext(SoundContext)
}

function soundUrl(name: string): string {
  return `${import.meta.env.BASE_URL}sounds/${name}.mp3`
}

/** Plays and swallows every failure. Resolves true only once the browser accepted the play(). */
function swallow(a: HTMLAudioElement): Promise<boolean> {
  try {
    const p: Promise<void> | undefined = a.play()
    return p ? p.then(() => true, () => false) : Promise.resolve(true)
  } catch {
    // missing file, blocked autoplay or no audio support: stay silent
    return Promise.resolve(false)
  }
}

/**
 * ambient.mp3 is a 64 s loop with half a second of the loop's own end before it and of its start
 * after it. Playing between these two points hides the silence MP3 encoders add, so there is no gap.
 */
export const LOOP_START = 0.5
export const LOOP_END = 64.5
const FADE_S = 1.5

type Ambient = {
  play(): Promise<boolean>
  pause(): void
  setVolume(v: number): void
  /** Web Audio only: does the browser let sound start without a press? Downloads nothing. */
  allowed?(): Promise<boolean>
}

/** A context that may play wakes up by itself soon after it is made. One that may not stays asleep. */
const WAKE_CHECKS = 8
const WAKE_CHECK_MS = 100

/** Gapless music through Web Audio. Null where the browser has none (the caller falls back). */
function webAudioLoop(url: string, volume: number): Ambient | null {
  if (typeof AudioContext === 'undefined') return null
  let ctx: AudioContext
  let gain: GainNode
  try {
    ctx = new AudioContext()
    gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(ctx.destination)
  } catch {
    return null
  }
  let level = volume
  let wanted = false
  let loading: Promise<boolean> | null = null
  const fadeTo = (v: number, seconds: number) => {
    const now = ctx.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(v, now + seconds)
  }
  const load = async () => {
    try {
      const res = await fetch(url)
      if (!res.ok) return false
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer())
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.loopStart = LOOP_START
      source.loopEnd = Math.min(LOOP_END, buffer.duration)
      source.connect(gain)
      source.start(0, LOOP_START)
      return true
    } catch {
      return false
    }
  }
  return {
    async allowed() {
      for (let i = 0; i < WAKE_CHECKS && ctx.state !== 'running'; i++) {
        await new Promise((done) => setTimeout(done, WAKE_CHECK_MS))
      }
      return ctx.state === 'running'
    },
    async play() {
      wanted = true
      try {
        // Inside the visitor's click: browsers only let sound start then.
        const resumed = ctx.resume().catch(() => {})
        loading ??= load()
        if (!(await loading)) {
          loading = null // a failed download may be retried on a later click
          return false
        }
        // Waking up takes a moment. A blocked context never answers, so do not wait for ever.
        await Promise.race([resumed, new Promise((done) => setTimeout(done, 1000))])
        if (!wanted) {
          void ctx.suspend()
          return true
        }
        if (ctx.state !== 'running') return false
        fadeTo(level, FADE_S)
        return true
      } catch {
        return false
      }
    },
    pause() {
      wanted = false
      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.value = 0
      ctx.suspend().catch(() => {})
    },
    setVolume(v) {
      level = v
      if (wanted) fadeTo(v, 0.05)
    },
  }
}

/**
 * Lazy audio engine. Nothing is requested until startAmbient() or playEffect() is called,
 * and every failure is swallowed.
 */
export function createEngine() {
  let ambient: Ambient | null = null
  let lastEffectAt = -Infinity
  const effectCache = new Map<Effect, HTMLAudioElement>()

  function make(name: string, volume: number): HTMLAudioElement | null {
    try {
      const a = new Audio(soundUrl(name))
      a.volume = volume
      return a
    } catch {
      return null
    }
  }

  /** The music player, made on first use. Null where there is no audio support at all. */
  function getAmbient(volume: number): Ambient | null {
    if (ambient) return ambient
    ambient = webAudioLoop(soundUrl('ambient'), volume)
    if (ambient) return ambient
    const el = make('ambient', volume)
    if (!el) return null
    el.loop = true
    ambient = {
      play: () => swallow(el),
      pause: () => el.pause(),
      setVolume: (v) => {
        el.volume = v
      },
    }
    return ambient
  }

  return {
    /** True or false once the browser has shown whether music may start by itself; null if it cannot be asked. */
    async mayAutoplay(volume: number): Promise<boolean | null> {
      if (typeof AudioContext === 'undefined') return null
      return (await getAmbient(volume)?.allowed?.()) ?? null
    },
    /** Resolves true once ambient is really playing, false if it was blocked or failed (the caller may retry on a later gesture). */
    startAmbient(volume: number): Promise<boolean> {
      const player = getAmbient(volume)
      if (!player) return Promise.resolve(false)
      player.setVolume(volume)
      return player.play()
    },
    stopAmbient() {
      try {
        ambient?.pause()
      } catch {
        // ignore
      }
    },
    playEffect(effect: Effect, volume: number) {
      // One press, one sound: a button's click gives way to the result it just caused.
      const now = Date.now()
      if (effect === 'click' && now - lastEffectAt < 80) return
      lastEffectAt = now
      let a = effectCache.get(effect)
      if (!a) {
        const made = make(effect, volume)
        if (!made) return
        a = made
        effectCache.set(effect, a)
      }
      a.volume = volume
      try {
        a.currentTime = 0
      } catch {
        // ignore
      }
      swallow(a)
    },
    setMusicVolume(v: number) {
      ambient?.setVolume(v)
    },
    setEffectsVolume(v: number) {
      for (const a of effectCache.values()) a.volume = v
    },
  }
}
