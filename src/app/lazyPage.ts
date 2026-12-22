import { createContext, createElement, lazy, useContext, type ComponentType } from 'react'

type PageModule<K extends string> = Record<K, ComponentType>

/**
 * Which try this is. The route error boundary counts up when it lets the page render again ("Try
 * again", or a move to another route), so a page whose import failed knows to import again. React's
 * own re-render straight after a failed import keeps the same number, so a chunk that keeps failing
 * is not fetched in a loop: it shows the error screen.
 */
export const LoadAttempt = createContext(0)

/**
 * A route page loaded on first visit, from a module's named export.
 *
 * React.lazy keeps a failed import for good, so a page whose chunk failed once (a dropped connection,
 * a deploy that replaced the chunk) stayed broken until a full reload. Here, after a failure, the next
 * try (see LoadAttempt) gets a fresh lazy wrapper that imports again. A page that loaded is never
 * imported twice.
 */
export function lazyPage<K extends string>(load: () => Promise<PageModule<K>>, name: K): ComponentType {
  let attempt = 0
  let failedOn: number | null = null
  const fresh = () =>
    lazy(() =>
      load().then(
        (m) => ({ default: m[name] }),
        (error: unknown) => {
          failedOn = attempt
          throw error
        },
      ),
    )
  let current = fresh()
  function Page() {
    attempt = useContext(LoadAttempt)
    if (failedOn !== null && failedOn !== attempt) {
      failedOn = null
      current = fresh()
    }
    return createElement(current)
  }
  Page.displayName = `lazyPage(${name})`
  return Page
}
