import type { Reference } from '../content/schema'
import styles from './SourceLink.module.css'

/** The accessible name starts with the visible text (WCAG 2.5.3), then names the source in full. */
export function SourceLink({ reference, children }: { reference: Reference; children: string }) {
  const name =
    children === 'Source'
      ? `Source: ${reference.apa} (opens in a new tab)`
      : `${children}. Source: ${reference.apa} (opens in a new tab)`
  return (
    <a className={styles.src} href={reference.url} target="_blank" rel="noopener noreferrer" aria-label={name}>
      {children}
    </a>
  )
}
