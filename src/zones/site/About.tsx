import { feedbackHref, loadSite, type SiteInfo } from '../../content/site'
import { ExternalLink, SitePage } from './SitePage'
import styles from './Site.module.css'

/** `/about`. The photo and email show only when set in content/site.json; nothing stands in for them. */
export function About({ site = loadSite() }: { site?: SiteInfo }) {
  return (
    <SitePage title="About" lede={`BA Quest Academy was built by ${site.name}.`}>
      <div className={styles.aboutRow}>
        {site.photo !== null && (
          <img
            className={styles.photo}
            src={`${import.meta.env.BASE_URL}${site.photo}`}
            alt={site.name}
            width={160}
            height={160}
          />
        )}
        <div className={styles.aboutText}>
          {site.bio.map((p) => (
            <p key={p} className={styles.p}>{p}</p>
          ))}
        </div>
      </div>
      <p className={styles.p}>{site.scope}</p>
      <h2 className={styles.h2}>Find me</h2>
      <ul className={styles.linkList}>
        <li><ExternalLink href={site.linkedin}>LinkedIn</ExternalLink></li>
        <li><ExternalLink href={site.portfolio}>Portfolio</ExternalLink></li>
        {site.email !== null && (
          <li>
            <a className={styles.link} href={`mailto:${site.email}`}>{site.email}</a>
          </li>
        )}
      </ul>
      {site.email !== null && (
        <p className={styles.p}>
          Found a mistake or have an idea? <a className={styles.link} href={feedbackHref(site.email)}>Send feedback by email</a>.
        </p>
      )}
    </SitePage>
  )
}
