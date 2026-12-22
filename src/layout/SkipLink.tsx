import type { MouseEvent } from 'react'
import styles from './Shell.module.css'

/**
 * the first focusable control skips the header. It moves focus in script: a plain "#main"
 * would change the hash route and show the not-found page. The href is "#/" so a middle-click or
 * "open in new tab" lands on the home page instead.
 *
 * it is the header's first child, so it sits inside the banner landmark (axe's best-practice
 * `region` rule flagged it outside any landmark). It is still the page's first focusable control.
 */
function skipToMain(e: MouseEvent<HTMLAnchorElement>) {
  e.preventDefault()
  document.getElementById('main')?.focus()
}

export function SkipLink() {
  return (
    <a href="#/" className={styles.skip} onClick={skipToMain}>
      Skip to main content
    </a>
  )
}
