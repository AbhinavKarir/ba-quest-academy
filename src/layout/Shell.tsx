import { Suspense, useCallback, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useBoardSync } from '../leaderboard/useBoardSync'
import { Footer } from './Footer'
import { Nav } from './Nav'
import { RouteErrorBoundary, RouteLoading } from './RouteBoundary'
import { RouteFocus } from './RouteFocus'
import styles from './Shell.module.css'

/**
 * Nav, main and footer. Inside <main>, the page (in App, the <Routes>) sits in ONE Suspense boundary
 * for every lazy zone page, wrapped in an error boundary. RouteFocus sits next to the page inside the
 * Suspense boundary, so focus moves to the new page's h1 only once a lazy page has loaded.
 *
 * Shell keeps the pathname focus was last handled for, outside the error boundary, so leaving the
 * error screen (or "Try again") still moves focus to the new page's h1.
 */
export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  // The online board's sync, mounted once for the whole app; it does nothing until the learner joins.
  useBoardSync()
  // The first load leaves focus alone: seeded with the first pathname.
  const lastFocused = useRef<string | null>(pathname)
  // The error screen has focus now, so whichever page shows next takes it.
  const onFailed = useCallback(() => {
    lastFocused.current = null
  }, [])
  return (
    <div className={styles.shell}>
      <Nav />
      <main id="main" tabIndex={-1} className={styles.main}>
        <RouteErrorBoundary onFailed={onFailed}>
          <Suspense fallback={<RouteLoading />}>
            <RouteFocus lastRef={lastFocused} />
            {children}
          </Suspense>
        </RouteErrorBoundary>
      </main>
      <Footer />
    </div>
  )
}
