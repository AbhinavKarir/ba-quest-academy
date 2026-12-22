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
      if (on) {
        // Turning sound on is itself a user gesture: ambient may start now.
        startedRef.current = true
        engine().startAmbient(cur.music)
      } else {
        startedRef.current = false
        engineRef.current?.stopAmbient()
      }
    },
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
    if (!cur.on) return
    engine().playEffect(effect, cur.effects)
  }, [])

  // Saved choice is ON on a fresh load: wait for the visitor's next click or keydown (the
  // gestures browsers accept for audio), then start ambient. "Started" is only recorded once
  // play() resolves; if the browser refuses, the listeners stay armed for the next gesture.
  useEffect(() => {
    if (!state.on || startedRef.current) return
    let pending = false
    let active = true
    const start = (e: Event) => {
      // A press on the sound control itself (e.g. turning sound off) is not the "next action".
      if ((e.target as Element | null)?.closest?.('[data-sound-control]')) return
      if (pending) return
      if (!stateRef.current.on || startedRef.current) {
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
          if (!stateRef.current.on) {
            engineRef.current?.stopAmbient()
            return
          }
          startedRef.current = true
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
  }, [state.on])

  // Release the ambient track if the provider unmounts.
  useEffect(
    () => () => {
      engineRef.current?.stopAmbient()
      startedRef.current = false
    },
    [],
  )

  const value = useMemo<SoundApi>(
    () => ({ on: state.on, music: state.music, effects: state.effects, setOn, setMusic, setEffects, play }),
    [state, setOn, setMusic, setEffects, play],
  )

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>
}
