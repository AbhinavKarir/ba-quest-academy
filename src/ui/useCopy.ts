import { useCallback, useEffect, useRef, useState } from 'react'

export const COPY_FAILED = "Copy didn’t work. Select the text and copy it yourself."

/**
 * A message for one always-rendered role="status" region. `announce` clears it first and sets it on
 * a later tick, so repeating the same message is announced again. Timers are cleaned up on unmount.
 */
export function useAnnounce() {
  const [status, setStatus] = useState('')
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const announce = useCallback((text: string) => {
    window.clearTimeout(timer.current)
    setStatus('')
    timer.current = window.setTimeout(() => setStatus(text), 50)
  }, [])

  /** Drop the message (and any pending one), e.g. when the text it talked about has changed. */
  const clear = useCallback(() => {
    window.clearTimeout(timer.current)
    setStatus('')
  }, [])

  return { status, announce, clear }
}

/**
 * Clipboard copy with feedback, shared by the Toolkit and the Story Lab.
 * `status` feeds one always-rendered role="status" region (see useAnnounce). `copiedKey` names the
 * button whose visible text should read "Copied" for two seconds. Timers are cleaned up on unmount.
 */
export function useCopy() {
  const { status, announce, clear } = useAnnounce()
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const copiedTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(copiedTimer.current), [])

  const copy = useCallback(
    async (key: string, text: string, done: string) => {
      try {
        if (!navigator.clipboard) throw new Error('no clipboard')
        await navigator.clipboard.writeText(text)
        announce(done)
        setCopiedKey(key)
        window.clearTimeout(copiedTimer.current)
        copiedTimer.current = window.setTimeout(() => setCopiedKey(null), 2000)
      } catch {
        announce(COPY_FAILED)
      }
    },
    [announce],
  )

  return { status, copiedKey, copy, announce, clear }
}
