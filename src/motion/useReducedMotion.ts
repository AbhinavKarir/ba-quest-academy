import { useEffect, useState } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

const hasMatchMedia = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'

/** True when the visitor asks for less motion. Live: follows the setting if it changes. matchMedia is missing in some test DOMs. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => hasMatchMedia() && window.matchMedia(QUERY).matches)
  useEffect(() => {
    if (!hasMatchMedia()) return
    const mq = window.matchMedia(QUERY)
    const onChange = () => setReduced(mq.matches)
    onChange()
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])
  return reduced
}
