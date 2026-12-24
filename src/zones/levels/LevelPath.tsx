import { useMemo, useState } from 'react'
import { loadLevels } from '../../content/levels'
import { currentStreak, isUnlocked, nextLevel } from '../../progress/game'
import { usePageTitle } from '../../layout/usePageTitle'
import { useProgress } from '../../progress/useProgress'
import { LevelTile, Panel } from '../../ui'
import styles from './LevelPath.module.css'

type Status = 'done' | 'active' | 'locked'
const STATUS_TEXT: Record<Status, string> = { done: 'Done', active: 'Next up', locked: 'Locked' }

export function LevelPath() {
  usePageTitle('Levels')
  const levels = useMemo(() => loadLevels(), [])
  const [progress] = useProgress()
  const next = nextLevel(levels, progress)
  const done = levels.filter((l) => progress.completedLevels.includes(l.id)).length
  // Read once per visit: the page does not need to tick over at midnight.
  const [now] = useState(() => new Date())
  const days = currentStreak(progress.streak, now)
  const pct = levels.length === 0 ? 0 : Math.round((done / levels.length) * 100)

  return (
    <div className={styles.page}>
      <section className={styles.main}>
        <h1 tabIndex={-1} className={styles.title}>
          Your quest
        </h1>
        <p className={styles.lede}>Each level is one skill, one banking scenario and a short quiz.</p>
        <ol className={styles.list}>
          {levels.map((l) => {
            const status: Status = progress.completedLevels.includes(l.id)
              ? 'done'
              : next?.id === l.id && isUnlocked(levels, progress, l.id)
                ? 'active'
                : 'locked'
            const body = (
              <>
                <LevelTile n={l.n} state={status} decorative />
                <div className={styles.text}>
                  <h2 className={styles.name}>{`Level ${l.n}: ${l.title}`}</h2>
                  <span className={styles.scenario}>{l.scenario}</span>
                </div>
                <span className={styles.status}>{STATUS_TEXT[status]}</span>
              </>
            )
            const cls = status === 'done' ? styles.row : `${styles.row} ${styles[status]}`
            return (
              <li key={l.id}>
                {status === 'locked' ? (
                  <div className={cls}>{body}</div>
                ) : (
                  <a className={cls} href={`#/levels/${l.id}`}>
                    {body}
                  </a>
                )}
              </li>
            )
          })}
          <li>
            <a className={`${styles.row} ${styles.expert}`} href="#/levels/expert">
              <div className={styles.text}>
                <h2 className={styles.name}>Expert mode</h2>
                <span className={styles.scenario}>For experienced BAs: spot the defect in a mixed backlog.</span>
              </div>
            </a>
          </li>
        </ol>
      </section>
      {/* After the main section in the DOM, so the h1 comes first; the grid places it beside or above. */}
      <aside className={styles.side}>
        <Panel as="div" className={styles.progress}>
          <h2 className={styles.label}>Your progress</h2>
          <p className={styles.xpLine}>
            <span className={styles.xp}>{progress.xp}</span>
            <span className={styles.xpUnit}>XP</span>
          </p>
          <div className={styles.bar} aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </div>
          <p className={styles.small}>{`${done} of ${levels.length} levels done.`}</p>
          <p className={styles.small}>{`Streak: ${days} ${days === 1 ? 'day' : 'days'}.`}</p>
          <a className={styles.workLink} href="#/my-work">Print or back up my work</a>
        </Panel>
      </aside>
    </div>
  )
}
