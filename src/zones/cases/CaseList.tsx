import { useMemo } from 'react'
import { loadCases } from '../../content/cases'
import { usePageTitle } from '../../layout/usePageTitle'
import { useProgress } from '../../progress/useProgress'
import styles from './Cases.module.css'

/** `/cases`: one card (a link) per case study, with a text "Done" tag. */
export function CaseList() {
  usePageTitle('Case studies')
  const all = useMemo(() => loadCases(), [])
  const [progress] = useProgress()
  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className={styles.title}>Case studies</h1>
      <p className={styles.lede}>
        Realistic briefs with competing stakeholders. Write the stories, then compare with a model answer.
      </p>
      <ul className={styles.list}>
        {all.map((c) => (
          <li key={c.id}>
            <div className={styles.itemBox}>
              <a href={`#/cases/${c.id}`} className={styles.item}>
                <span className={styles.itemText}>
                  <span className={styles.itemTitle}>{c.title}</span>
                  <span className={styles.itemScenario}>{c.scenario}</span>
                </span>
                {progress.casesDone.includes(c.id) && <span className={styles.doneTag}>Done</span>}
              </a>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
