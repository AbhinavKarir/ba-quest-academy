import { createContext, useContext } from 'react'

export type Effect = 'correct' | 'unlock' | 'badge' | 'hint'

export type SoundApi = {
  on: boolean
  setOn(on: boolean): void
  music: number
  effects: number
  setMusic(v: number): void
  setEffects(v: number): void
  play(effect: Effect): void
}

/** Inert fallback so components render (off, silent) outside a SoundProvider. */
const INERT: SoundApi = {
  on: false,
  setOn() {},
  music: 0.4,
  effects: 0.6,
  setMusic() {},
  setEffects() {},
  play() {},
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
 * Lazy audio engine. Nothing is constructed (so nothing is requested) until
 * startAmbient() or play() is called, and every failure is swallowed.
 */
export function createEngine() {
  let ambient: HTMLAudioElement | null = null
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

  return {
    /** Resolves true once ambient is really playing, false if it was blocked or failed (the caller may retry on a later gesture). */
    startAmbient(volume: number): Promise<boolean> {
      if (!ambient) {
        ambient = make('ambient', volume)
        if (!ambient) return Promise.resolve(false)
        ambient.loop = true
      }
      ambient.volume = volume
      return swallow(ambient)
    },
    stopAmbient() {
      try {
        ambient?.pause()
      } catch {
        // ignore
      }
    },
    playEffect(effect: Effect, volume: number) {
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
      if (ambient) ambient.volume = v
    },
    setEffectsVolume(v: number) {
      for (const a of effectCache.values()) a.volume = v
    },
  }
}
