import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { feedbackHref, loadSite, type SiteInfo } from '../content/site'
import { FOOTER_TEXT } from './footerText'
import styles from './Shell.module.css'
import { ThemeControl } from './ThemeControl'

/** L12: names a translation tool must leave as written (longest first, so a name is not split). */
const KEEP = [
  'International Institute of Business Analysis™',
  'Business Analysis Body of Knowledge®',
  'International Institute of Business Analysis',
  'BA Quest Academy',
  'BABOK® Guide',
  'IIBA®',
  'CBAP®',
  'CCBA®',
  'ECBA™',
]

/** The text with each kept name in a translate="no" span; the text content stays exactly the same. */
function keepNames(text: string) {
  const pattern = new RegExp(`(${KEEP.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`)
  return text.split(pattern).map((part, i) =>
    KEEP.includes(part) ? (
      <span key={i} translate="no">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  )
}

const SITE_LINKS = [
  ['How to use the site', '/guide'],
  ['My work', '/my-work'],
  ['References', '/references'],
  ['About', '/about'],
  ['Privacy', '/privacy'],
  ['Accessibility', '/accessibility'],
  ['Credits', '/credits'],
] as const

/** No open-source licence; the copyright notice is the footer's last line. */
const COPYRIGHT = '© 2026 Abhinav Karir. All rights reserved.'

export function Footer({ site = loadSite() }: { site?: SiteInfo }) {
  return (
    <footer className={styles.footer}>
      <nav aria-label="Site">
        <ul className={styles.footerLinks}>
          {SITE_LINKS.map(([label, to]) => (
            <li key={to}>
              <Link to={to} className={styles.footerLink}>{label}</Link>
            </li>
          ))}
          {site.email !== null && (
            <li>
              <a href={feedbackHref(site.email)} className={styles.footerLink}>Send feedback by email</a>
            </li>
          )}
        </ul>
      </nav>
      <ThemeControl />
      <p>{keepNames(FOOTER_TEXT)}</p>
      <p>Built by Abhinav Karir</p>
      <p>{COPYRIGHT}</p>
    </footer>
  )
}
