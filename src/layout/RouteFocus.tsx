import { useEffect, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * On a route change (not the first load), focus moves to the new page's h1, or to <main> when the
 * page has none, so keyboard and screen reader users start at the top of the new page. This is the
 * one place that does it, including after a link in the phone menu.
 *
 * Shell renders it inside the Suspense boundary, next to the page, so the effect runs only after a
 * lazy page has loaded and committed (its h1 is in the DOM by then).
 *
 * `lastRef` (the pathname focus was last handled for) belongs to Shell, outside the error boundary: the
 * error screen unmounts RouteFocus, and a fresh one must still see that the page has changed.
 * Shell sets it to null when the error screen takes focus, so whatever page comes next, even the same
 * route after "Try again", takes focus.
 */
export function RouteFocus({ lastRef }: { lastRef: RefObject<string | null> }): null {
  const { pathname } = useLocation()
  useEffect(() => {
    // Comparing with the last pathname (not a "mounted" flag) keeps StrictMode's second run quiet.
    if (lastRef.current === pathname) return
    lastRef.current = pathname
    const main = document.getElementById('main')
    const h1 = main?.querySelector('h1')
    if (h1) {
      if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1')
      h1.focus()
    } else {
      main?.focus()
    }
  }, [pathname, lastRef])
  return null
}
