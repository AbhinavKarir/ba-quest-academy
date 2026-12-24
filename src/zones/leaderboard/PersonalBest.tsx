import { useMemo, useState } from 'react'
import { loadLevels } from '../../content/levels'
import { useProgress } from '../../progress/useProgress'
import { personalBest } from './personalBest'
import styles from './Leaderboard.module.css'

/** "My best": the learner's own numbers, from this browser only. Text labels carry every number. */
export function PersonalBest() {
  const [progress] = useProgress()
  const levels = useMemo(() => loadLevels(), [])
  // Read once per visit: the page does not need to tick over at midnight.
  const [now] = useState(() => new Date())
  const best = useMemo(() => personalBest(progress, levels, now), [progress, levels, now])
  const rows: { label: string; value: string }[] = [
    { label: 'XP', value: String(best.xp) },
    { label: 'Levels finished', value: `${best.levelsDone} of ${best.levelsTotal}` },
    { label: 'Current streak', value: `${best.streak} ${best.streak === 1 ? 'day' : 'days'}` },
    { label: 'Challenges finished', value: String(best.challengesDone) },
    { label: 'Case studies finished', value: String(best.casesDone) },
    { label: 'Expert questions answered', value: String(best.expertDone) },
  ]
  return (
    <section aria-labelledby="best-heading" className={styles.view}>
      <h2 id="best-heading" className={styles.h2}>
        My best
      </h2>
      <p className={styles.note}>These numbers are saved in this browser only. Nothing is sent unless you join the online board.</p>
      <ul className={styles.stats} aria-label="Your best numbers">
        {rows.map((r) => (
          <li key={r.label} className={styles.stat}>
            <span className={styles.statLabel}>{r.label}</span>
            <span className={styles.statValue}>{r.value}</span>
          </li>
        ))}
      </ul>
      <h3 className={styles.h3}>Badges</h3>
      {best.badges.length === 0 ? (
        <p className={styles.note}>No badges yet.</p>
      ) : (
        <ul className={styles.badges} aria-label="Badges">
          {best.badges.map((name) => (
            <li key={name} className={styles.badge}>
              {name}
            </li>
          ))}
        </ul>
      )}
      <p className={styles.note}>
        <a href="#/my-work">Print or back up my work</a>
      </p>
    </section>
  )
}
