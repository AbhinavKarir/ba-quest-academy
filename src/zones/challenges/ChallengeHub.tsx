import { useMemo } from 'react'
import { loadChallenges, type ChallengeKind } from '../../content/challenges'
import { usePageTitle } from '../../layout/usePageTitle'
import { useProgress } from '../../progress/useProgress'
import styles from './Challenges.module.css'

const GROUPS: { kind: ChallengeKind; title: string }[] = [
  { kind: 'fix', title: 'Fix the story' },
  { kind: 'spot', title: 'Spot the problem' },
  { kind: 'split', title: 'Split the epic' },
  { kind: 'prioritise', title: 'Prioritise the backlog' },
]

/** `/challenges`: the four kinds of challenge, each item a link, with a text "Done" tag. */
export function ChallengeHub() {
  usePageTitle('Challenges')
  const all = useMemo(() => loadChallenges(), [])
  const [progress] = useProgress()
  const doneCount = all.filter((c) => progress.challengesDone.includes(c.id)).length

  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className={styles.title}>Challenges</h1>
      <p className={styles.lede}>Short practice rounds. Each one you finish earns XP.</p>
      <p className={styles.progress}>{`${doneCount} of ${all.length} done.`}</p>
      {GROUPS.map((g) => {
        const items = all.filter((c) => c.kind === g.kind)
        if (items.length === 0) return null
        return (
          <section key={g.kind} aria-labelledby={`hub-${g.kind}`} className={styles.group}>
            <h2 id={`hub-${g.kind}`} className={styles.h2}>
              {g.title}
            </h2>
            <ul className={styles.list}>
              {items.map((c) => (
                <li key={c.id}>
                  <div className={styles.itemBox}>
                    <a href={`#/challenges/${c.id}`} className={styles.item}>
                      <span className={styles.itemTitle}>{c.title}</span>
                      {progress.challengesDone.includes(c.id) && <span className={styles.doneTag}>Done</span>}
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
