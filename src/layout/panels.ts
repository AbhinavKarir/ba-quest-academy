import { useEffect } from 'react'

const EVENT = 'bqa:panel-open'

/** Tell the other header panels that this one just opened. */
export function announcePanelOpen(source: string): void {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: source }))
}

/** Run `close` whenever a different header panel announces that it opened. */
export function useClosedByOtherPanel(source: string, close: () => void): void {
  useEffect(() => {
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== source) close()
    }
    window.addEventListener(EVENT, onOpen)
    return () => window.removeEventListener(EVENT, onOpen)
  }, [source, close])
}
