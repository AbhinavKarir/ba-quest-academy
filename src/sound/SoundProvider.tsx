import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { loadProgress, saveProgress } from '../progress/store'
import { createEngine, SoundContext } from './sound'
import type { Effect, SoundApi } from './sound'

const clamp = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

export function SoundProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => loadProgress().sound)
  const stateRef = useRef(state)
  const engineRef = useRef<ReturnType<typeof createEngine> | null>(null)
  // True once ambient has been started (by the toggle click or the first gesture).
  const startedRef = useRef(false)
  // How many things (videos) want the music silent right now. The saved sound choice is untouched.
  const heldRef = useRef(0)

  const engine = () => (engineRef.current ??= createEngine())

  const commit = useCallback((next: typeof state) => {
    stateRef.current = next
    setState(next)
    saveProgress({ ...loadProgress(), sound: next })
  }, [])

  const setOn = useCallback(
    (on: boolean) => {
      const cur = stateRef.current
      if (cur.on === on) return
      commit({ ...cur, on })
      if (on && cur.musicOn) {
        // Turning sound on is itself a user gesture: ambient may start now.
        startedRef.current = true
        if (heldRef.current === 0) engine().startAmbient(cur.music)
      } else if (!on) {
        startedRef.current = false
        engineRef.current?.stopAmbient()
      }
    },
    [commit],
  )

  const setMusicOn = useCallback(
    (musicOn: boolean) => {
      const cur = stateRef.current
      if (cur.musicOn === musicOn) return
      commit({ ...cur, musicOn })
      if (musicOn && cur.on) {
        startedRef.current = true
        if (heldRef.current === 0) engine().startAmbient(cur.music)
      } else if (!musicOn) {
        startedRef.current = false
        engineRef.current?.stopAmbient()
      }
    },
    [commit],
  )

  const setEffectsOn = useCallback(
    (effectsOn: boolean) => commit({ ...stateRef.current, effectsOn }),
    [commit],
  )

  const setMusic = useCallback(
    (v: number) => {
      const music = clamp(v)
      commit({ ...stateRef.current, music })
      engineRef.current?.setMusicVolume(music)
    },
    [commit],
  )

  const setEffects = useCallback(
    (v: number) => {
      const effects = clamp(v)
      commit({ ...stateRef.current, effects })
      engineRef.current?.setEffectsVolume(effects)
    },
    [commit],
  )

  const play = useCallback((effect: Effect) => {
    const cur = stateRef.current
    if (!cur.on || !cur.effectsOn) return
    engine().playEffect(effect, cur.effects)
  }, [])

  const hold = useCallback((on: boolean) => {
    heldRef.current = Math.max(0, heldRef.current + (on ? 1 : -1))
    if (on) {
      engineRef.current?.stopAmbient()
      return
    }
    const cur = stateRef.current
    if (heldRef.current === 0 && startedRef.current && cur.on && cur.musicOn && !document.hidden) {
      void engine().startAmbient(cur.music)
    }
  }, [])

  // Saved choice is ON on a fresh load: wait for the visitor's next click or keydown (the
  // gestures browsers accept for audio), then start ambient. "Started" is only recorded once
  // play() resolves; if the browser refuses, the listeners stay armed for the next gesture.
  useEffect(() => {
    if (!state.on || !state.musicOn || startedRef.current) return
    let pending = false
    let active = true
    const start = (e: Event) => {
      // A press on the sound control itself (e.g. turning sound off) is not the "next action".
      if ((e.target as Element | null)?.closest?.('[data-sound-control]')) return
      if (pending || heldRef.current > 0) return
      if (!stateRef.current.on || !stateRef.current.musicOn || startedRef.current) {
        remove()
        return
      }
      pending = true
      void engine()
        .startAmbient(stateRef.current.music)
        .then((ok) => {
          pending = false
          if (!active) return
          if (!ok) return // blocked: stay armed
          if (!stateRef.current.on || !stateRef.current.musicOn) {
            engineRef.current?.stopAmbient()
            return
          }
          startedRef.current = true
          // A video may have started while the music was loading.
          if (heldRef.current > 0) engineRef.current?.stopAmbient()
          remove()
        })
    }
    const remove = () => {
      window.removeEventListener('click', start)
      window.removeEventListener('keydown', start)
    }
    window.addEventListener('click', start)
    window.addEventListener('keydown', start)
    return () => {
      active = false
      remove()
    }
  }, [state.on, state.musicOn])

  // Every link and button makes a soft tick.
  useEffect(() => {
    // Decided before the button's own handler runs, because the press may disable the button;
    // played after it, so a result sound can take the tick's place.
    let live = false
    const before = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.('a[href], button, summary')
      live = !!el && el.getAttribute('aria-disabled') !== 'true'
    }
    const after = () => {
      if (live) play('click')
      live = false
    }
    window.addEventListener('click', before, true)
    window.addEventListener('click', after)
    return () => {
      window.removeEventListener('click', before, true)
      window.removeEventListener('click', after)
    }
  }, [play])

  // Music stops while the tab is in the background and comes back with it.
  useEffect(() => {
    const onVisibility = () => {
      if (!startedRef.current) return
      if (document.hidden) engineRef.current?.stopAmbient()
      else if (heldRef.current === 0) void engineRef.current?.startAmbient(stateRef.current.music)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // Release the ambient track if the provider unmounts.
  useEffect(
    () => () => {
      engineRef.current?.stopAmbient()
      startedRef.current = false
    },
    [],
  )

  const value = useMemo<SoundApi>(
    () => ({ ...state, setOn, setMusicOn, setEffectsOn, setMusic, setEffects, play, hold }),
    [state, setOn, setMusicOn, setEffectsOn, setMusic, setEffects, play, hold],
  )

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>
}
