import { Link } from 'react-router-dom'
import { ExternalLink, Section, SitePage } from './SitePage'
import styles from './Site.module.css'

/** `/credits`: third-party work and its licences. The copyright notice is added at launch. */
export function Credits() {
  return (
    <SitePage title="Credits" lede="The people and projects this site stands on.">
      <Section title="Fonts">
        <p className={styles.p}>
          Public Sans (copyright The Public Sans Project Authors), Source Serif 4 (copyright Adobe) and Silkscreen
          (copyright The Silkscreen Project Authors), under the SIL Open Font License 1.1, served from the site itself
          through the Fontsource packages.
        </p>
        <ul className={styles.linkList}>
          <li><ExternalLink href="https://openfontlicense.org">SIL Open Font License 1.1</ExternalLink></li>
        </ul>
      </Section>
      <Section title="Illustration">
        <p className={styles.p}>
          The line drawing on the home page comes from Hairline, by Lucas Marques, under the MIT licence.
        </p>
        <ul className={styles.linkList}>
          <li><ExternalLink href="https://github.com/lucasmarkes/hairline">Hairline</ExternalLink></li>
        </ul>
      </Section>
      <Section title="Code">
        <p className={styles.p}>React, React Router, Vite and Zod, all under the MIT licence.</p>
      </Section>
      <Section title="Online board">
        <p className={styles.p}>Supabase hosts the online board’s database when it is switched on.</p>
        <p className={styles.p}>
          PGlite (under the Apache License 2.0 or the PostgreSQL License) runs a copy of that database for tests and
          local trials; it isn’t part of the site.
        </p>
      </Section>
      <Section title="Sound">
        <p className={styles.p}>The background music, “Dusk Study Loop”, was made in Veena Studio for this site.</p>
        <p className={styles.p}>The sound effects are original and were made for this site.</p>
      </Section>
      <Section title="Research">
        <p className={styles.p}>
          The ideas about user stories and requirements come from published research and practice. Every source is on
          the <Link className={styles.link} to="/references">References page</Link>.
        </p>
      </Section>
    </SitePage>
  )
}
