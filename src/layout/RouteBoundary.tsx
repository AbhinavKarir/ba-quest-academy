import { Component, createRef, useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { LoadAttempt } from '../app/lazyPage'
import { Button } from '../ui'
import { useAnnounce } from '../ui/useCopy'
import { ERROR_TITLE } from './usePageTitle'
import styles from '../zones/placeholder/Placeholder.module.css'

/**
 * The Suspense fallback while a page chunk loads: one short line, no heading. The status line is
 * rendered empty, then filled, so screen readers announce it (B14).
 */
export function RouteLoading() {
  const { status, announce } = useAnnounce()
  useEffect(() => {
    announce('Loading…')
  }, [announce])
  return (
    <div className={styles.page}>
      <p role="status" data-testid="route-loading" className={styles.lede}>
        {status}
      </p>
    </div>
  )
}

type InnerProps = { children: ReactNode; pathname: string; reload: () => void; onFailed?: () => void }
type InnerState = { failed: boolean; pathname: string; attempt: number }

class Boundary extends Component<InnerProps, InnerState> {
  state: InnerState = { failed: false, pathname: this.props.pathname, attempt: 0 }
  heading = createRef<HTMLHeadingElement>()

  static getDerivedStateFromError(): Partial<InnerState> {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: InnerProps, state: InnerState): Partial<InnerState> | null {
    // Moving to another page (a nav link) tries again there; a new attempt lets a failed lazyPage import again.
    return props.pathname === state.pathname
      ? null
      : { failed: false, pathname: props.pathname, attempt: state.attempt + 1 }
  }

  componentDidCatch() {
    // The message has replaced the page; start keyboard and screen reader users there.
    document.title = ERROR_TITLE
    this.heading.current?.focus()
    this.props.onFailed?.()
  }

  // Render the page again: a lazyPage imports its chunk again (parked item 11).
  retry = () => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }))

  render() {
    if (!this.state.failed) {
      return <LoadAttempt.Provider value={this.state.attempt}>{this.props.children}</LoadAttempt.Provider>
    }
    return (
      <div className={styles.page}>
        <h1 ref={this.heading} tabIndex={-1} className={styles.title}>
          This page didn’t load.
        </h1>
        <div className={styles.actions}>
          <Button variant="primary" onClick={this.retry}>
            Try again
          </Button>
          <Button variant="secondary" onClick={this.props.reload}>
            Reload the page
          </Button>
        </div>
      </div>
    )
  }
}

const reloadPage = () => window.location.reload()

/**
 * Wraps the route Suspense: if a page chunk fails to load (or a page throws while rendering), it
 * shows a short message with "Try again" (renders the page again, so a lazyPage imports again) and
 * "Reload the page", instead of a blank page. No error details are shown. `onFailed` runs once the
 * message has taken focus.
 */
export function RouteErrorBoundary({
  children,
  reload = reloadPage,
  onFailed,
}: {
  children: ReactNode
  reload?: () => void
  onFailed?: () => void
}) {
  const { pathname } = useLocation()
  return (
    <Boundary pathname={pathname} reload={reload} onFailed={onFailed}>
      {children}
    </Boundary>
  )
}
