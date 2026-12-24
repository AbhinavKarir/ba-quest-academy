import { boardConfig } from '../../leaderboard/config'
import { ExternalLink, Section, SitePage } from './SitePage'
import styles from './Site.module.css'

/** `/privacy`: plain language, and only what the code does. */
export function Privacy() {
  return (
    <SitePage title="Privacy" lede="Short version: this site itself collects nothing about you unless you join the online leaderboard.">
      <Section title="What this site does not do">
        <ul className={styles.list}>
          <li>There are no accounts and no sign-in.</li>
          <li>There are no ads.</li>
          <li>There are no analytics and no tracking cookies.</li>
          <li>
            The site’s own code sends nothing about you anywhere unless you join the online leaderboard (see below).
          </li>
        </ul>
      </Section>
      <Section title="Where your progress lives">
        <p className={styles.p}>
          Your progress (XP, finished levels, challenges and case studies, badges, your streak and the date you last
          played, saved Story Lab stories and your sound choice) is saved in this browser, in its localStorage. It stays
          on your device, unless you join the online leaderboard: then the items you have finished, before and after
          joining, are sent to it (see below). If you use a different browser or device, you start fresh, unless you
          bring a backup.
        </p>
        <p className={styles.p}>
          You can download a backup and restore it on the <a href="#/my-work">My work</a> page. The file is made and read
          in your browser and is never sent anywhere. It holds your progress and your writing in plain text, but not the
          leaderboard’s secret code, so keep it as private as your notes. A name you type for the printed summary isn’t
          saved.
        </p>
        <p className={styles.p}>
          Your light or dark choice (Appearance, at the bottom of every page) is kept there too, on its own, under
          the name bqa.theme.v1. It is never sent anywhere.
        </p>
        <p className={styles.p}>
          The same place keeps writing you have not finished yet (in the Story Lab, a lesson task, a Fix the story
          challenge or a case study), so it is still there when you come back. Each one is cleared when you pass it or
          add it to your backlog.
        </p>
        <p className={styles.p}>
          To clear it, delete the stored data for abhinavkarir.github.io in your browser’s settings (look for site data,
          or cookies and site data). The site has no reset button of its own yet. Clearing the data removes all your
          progress. If you joined the online leaderboard, leave it first (see below).
        </p>
      </Section>
      <Section title="The leaderboard">
        <p className={styles.p}>
          The Leaderboard page has two views. “My best” is worked out from your progress in this browser and never
          leaves this device.
        </p>
        <p className={styles.p}>
          The online board is opt-in: nothing is sent to it unless you choose to join.{' '}
          {boardConfig() === null
            ? 'It is switched off until the site owner turns it on. When it is on, it is hosted on Supabase, a database service.'
            : 'It is switched on. It is hosted on Supabase, a database service.'}
        </p>
        <p className={styles.p}>If you join, the board stores:</p>
        <ul className={styles.list}>
          <li>your nickname</li>
          <li>your class code, if you add one</li>
          <li>each item you finish, with its points, the time it reached the board, and whether it counts toward this week</li>
          <li>when you joined, and when you changed your nickname or class code</li>
          <li>
            a scrambled copy (a SHA-256 hash) of a secret code saved in this browser, so only this browser can change or
            remove your entry
          </li>
        </ul>
        <p className={styles.p}>
          Anyone can see your nickname, your class code and your points on the board. The board never asks for your
          real name or email. The board’s database stores no email and no IP address. Supabase may keep its own
          server logs and backups, which can include IP addresses, under its own privacy policy.
        </p>
        <ul className={styles.linkList}>
          <li>
            <ExternalLink href="https://supabase.com/privacy">Supabase’s privacy policy</ExternalLink>
          </li>
        </ul>
        <p className={styles.p}>
          You can leave at any time. “Leave the board” deletes your nickname and every score from the board.
          “Forget on this device”, offered when leaving can’t reach the board, does not: it only removes
          the board’s data from this browser, and your nickname and scores stay on the board until the site owner
          removes them. Your progress on this device stays either way.
        </p>
        <p className={styles.p}>
          The site owner can remove any nickname or class code, or hide an entry from the board, for example one that
          is rude or pretends to be someone else. Removing a nickname removes its scores too.
        </p>
        <p className={styles.p}>
          While you are on the board, this browser keeps your secret code, your nickname and class code, when you
          joined, and lists of the items sent or waiting to be sent, in localStorage, under the name bqa.board.v1.
          Leaving removes it. Clearing site data removes it, but it does not remove you from the board, so leave the board first.
        </p>
      </Section>
      <Section title="Hosting">
        <p className={styles.p}>
          The site is hosted on GitHub Pages. GitHub logs each visitor’s IP address for security purposes, under
          GitHub’s own privacy statement. This site adds no tracking of its own.
        </p>
        <ul className={styles.linkList}>
          <li>
            <ExternalLink href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
              GitHub’s privacy statement
            </ExternalLink>
          </li>
        </ul>
      </Section>
      <Section title="Links to other sites">
        <p className={styles.p}>
          Some links, such as sources and my LinkedIn profile, leave this site and open in a new tab. Those sites have
          their own privacy practices, which I do not control.
        </p>
      </Section>
    </SitePage>
  )
}
