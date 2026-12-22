import type { ReactNode } from 'react'
import { usePageTitle } from '../../layout/usePageTitle'
import styles from './Site.module.css'

/** Shared frame for the credibility pages: an h1 that takes focus on navigation, a lede, then sections. */
export function SitePage({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  usePageTitle(title)
  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className={styles.title}>{title}</h1>
      <p className={styles.lede}>{lede}</p>
      {children}
    </div>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.h2}>{title}</h2>
      {children}
    </section>
  )
}

/** A link that opens in a new tab; the accessible name says so and starts with the visible text. */
export function ExternalLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      className={styles.link}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${children} (opens in a new tab)`}
    >
      {children}
    </a>
  )
}
