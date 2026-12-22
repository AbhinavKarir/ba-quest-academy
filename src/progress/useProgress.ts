import { useCallback, useEffect, useState } from 'react'
import { loadProgress, saveProgress, type Progress } from './store'

export const PROGRESS_EVENT = 'bqa:progress'

/**
 * Progress from localStorage, kept in step across components (a custom event after each save)
 * and across tabs (the window storage event).
 */
export function useProgress(): [Progress, (update: (p: Progress) => Progress) => void] {
  const [progress, setProgress] = useState<Progress>(loadProgress)

  useEffect(() => {
    const reread = () => setProgress(loadProgress())
    window.addEventListener('storage', reread)
    window.addEventListener(PROGRESS_EVENT, reread)
    // Catch a save that happened between the first render and this effect.
    reread()
    return () => {
      window.removeEventListener('storage', reread)
      window.removeEventListener(PROGRESS_EVENT, reread)
    }
  }, [])

  const update = useCallback((fn: (p: Progress) => Progress) => {
    // Apply to the latest saved copy, not to whatever this component last rendered.
    saveProgress(fn(loadProgress()))
    window.dispatchEvent(new Event(PROGRESS_EVENT))
  }, [])

  return [progress, update]
}
