import { useMemo } from 'react'
import { loadReferences } from '../../content/load'
import { SitePage } from './SitePage'
import styles from './Site.module.css'

/** `/references`: every source behind the site's claims, open-access first. */
export function References() {
  const refs = useMemo(
    () =>
      [...loadReferences()].sort(
        (a, b) => Number(b.openAccess) - Number(a.openAccess) || a.apa.localeCompare(b.apa, 'en'),
      ),
    [],
  )
  return (
    <SitePage
      title="References"
      lede="These are the sources cited in the lessons, challenges, case studies and toolkit. Open-access sources come first, so you can read them without a paywall."
    >
      <p className={styles.count}>{`${refs.length} sources`}</p>
      <ul className={styles.refList}>
        {refs.map((r) => (
          <li key={r.id} data-ref={r.id} className={styles.refItem}>
            {r.openAccess && <span className={styles.tag}>Open access</span>}
            <a
              className={styles.refLink}
              href={r.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${r.apa} (opens in a new tab)`}
            >
              {r.apa}
            </a>
          </li>
        ))}
      </ul>
    </SitePage>
  )
}
