import { useMemo } from 'react'
import { loadReferences } from '../../content/load'
import { SourceLink } from '../../ui'
import { ExternalLink, Section, SitePage } from './SitePage'
import { loadSite } from '../../content/site'
import styles from './Site.module.css'

/** `/accessibility`: the target, what is done, how it was checked, and what is still missing. */
export function Accessibility() {
  const wcag = useMemo(() => loadReferences().find((r) => r.id === 'w3c2023wcag22'), [])
  const site = loadSite()
  return (
    <SitePage
      title="Accessibility"
      lede="This site aims to meet WCAG 2.2 AA. Here is what is in place, how it was checked, and what is still missing."
    >
      <Section title="The target">
        <p className={styles.p}>
          The target is WCAG 2.2 level AA, the current version of the web accessibility guidelines. I have not claimed
          full conformance, because no one else has audited the site yet.
        </p>
        {wcag && <SourceLink reference={wcag}>What is new in WCAG 2.2</SourceLink>}
      </Section>
      <Section title="What is done">
        <ul className={styles.list}>
          <li>A “Skip to main content” link comes first on every page, so you can pass the menu with one key.</li>
          <li>Each page has its own title, so tabs, history and bookmarks say which page is which.</li>
          <li>Every drag has a click and keyboard alternative, so nothing needs a pointer drag.</li>
          <li>Focus is always visible, with a thick ring.</li>
          <li>
            The moving figure on the home page is still within 5 seconds, and a Pause animation button stops it sooner. If
            your device asks for less motion, it does not move at all, and other animation stops too.
          </li>
          <li>
            Buttons and links are at least 44 pixels tall. Radio buttons and checkboxes are 24 pixels, inside labels
            you can also click.
          </li>
          <li>Text is at least 15 pixels, and text colours meet a 4.5 to 1 contrast ratio.</li>
          <li>
            A dark theme is available: choose Dark under Appearance at the bottom of every page, or System to follow
            your device. Its colours were checked for contrast by automated tests, and axe found no problems in it on
            the pages listed under How it was checked, but no one who relies on a dark theme has reviewed it yet.
          </li>
          <li>When you move to a new page, focus moves to its heading.</li>
          <li>
            The two videos never start by themselves. They have no speech, and what they show is also written on the page
            next to them. The site’s music stops while one plays.
          </li>
          <li>
            After a check on a lesson task, a Fix the story challenge or a case study finds something to fix, focus moves
            to the first box that needs work, and the coach summary is read with it.
          </li>
          <li>Results, such as a correct answer or a moved card, are placed in status messages that screen readers can announce.</li>
          <li>
            Pressing Check in the Story Lab or on a case study gives one status message, and a passed lesson task
            gives one too. The coach summary is not announced on its own, so it is no longer read several times.
          </li>
          <li>
            What you type in the Story Lab, a lesson task, a challenge rewrite or a case study is kept in this browser
            until you pass it or add it, so leaving the page does not lose it.
          </li>
          <li>
            The online board is a table with column headers and a header cell for each row, and your own row says
            “(you)” in words, not only with colour.
          </li>
          <li>After you join or leave the online board, focus moves to its heading and a status message says what happened.</li>
        </ul>
      </Section>
      <Section title="How it was checked">
        <ul className={styles.list}>
          <li>
            Each page was checked in Chrome, driven by a script, at phone widths of 390 and 360 pixels (most also at
            1280), to confirm nothing scrolls sideways. The level unlocked dialog was checked at 320 and 360 pixels
            too.
          </li>
          <li>
            A script walked through the levels, challenges, case studies and toolkit with the keyboard and checked that
            every stop shows a focus ring.
          </li>
          <li>Automated tests check the colour contrast and that every page has a main heading. Touch target sizes were measured in Chrome.</li>
          <li>A script checked in Chrome that animation is off when reduced motion is on.</li>
          <li>
            The automated checker axe found no problems on the home page, a lesson, the Story Lab, a case study and the
            Toolkit. Automated tools find only some problems, so this is not the same as full conformance.
          </li>
          <li>
            In the dark theme, axe also found no problems on the home page, a lesson, the Story Lab, a case study, the
            Toolkit, a Split the epic challenge and the leaderboard after joining, at 1280 and 390 pixels.
          </li>
          <li>
            A script drove the leaderboard with the keyboard only in Chrome, against a local copy of its database:
            joining, switching boards, changing the nickname and leaving.
          </li>
          <li>
            axe’s WCAG 2.2 A and AA rules found no problems on the leaderboard at 1280 and 390 pixels: My best, the
            online board before and after joining, a join error, the rename form and the leave question.
          </li>
        </ul>
      </Section>
      <Section title="Known gaps">
        <ul className={styles.list}>
          <li>
            The cheat sheet PDF is untagged, so a screen reader may read it poorly. The Toolkit page has the same
            content as real text.
          </li>
          <li>Everything, drag and drop included, was checked in Chrome only, not in Safari or Firefox.</li>
          <li>The videos have no audio description. The text beside them covers the same points.</li>
          <li>No formal audit by a person with a disability has been done yet.</li>
          <li>There has been no full screen reader pass yet.</li>
          <li>Forced colours (high contrast) mode was only imitated in Chrome, not tested on Windows.</li>
          <li>The online board was checked only against a local copy of its database, not the real hosted one.</li>
        </ul>
      </Section>
      <Section title="Tell me about a problem">
        <p className={styles.p}>If something is hard to use, please say so.</p>
        <ul className={styles.linkList}>
          <li><ExternalLink href={site.linkedin}>LinkedIn</ExternalLink></li>
          {site.email !== null && (
            <li><a className={styles.link} href={`mailto:${site.email}`}>{site.email}</a></li>
          )}
        </ul>
      </Section>
    </SitePage>
  )
}
