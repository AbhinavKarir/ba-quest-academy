import { useMemo, useState } from 'react'
import { loadCases } from '../../content/cases'
import { loadChallenges } from '../../content/challenges'
import { loadExpert, loadLevels } from '../../content/levels'
import { usePageTitle } from '../../layout/usePageTitle'
import { torontoDay } from '../../progress/torontoDay'
import { useProgress } from '../../progress/useProgress'
import { Button } from '../../ui'
import { personalBest } from '../leaderboard/personalBest'
import { criteriaLines, withLegacy, type LabStory } from '../practice/exportStory'
import { BackupPanel } from './BackupPanel'
import { longDate } from './longDate'
import { LEVEL_SKILLS } from './skills'
import styles from './MyWork.module.css'

/** With this many stories or fewer, all are ticked at first; a longer list starts with the first ones. */
const FIRST_PICKS = 3

/** `/my-work`: one sheet with badges and chosen stories to print or save as a PDF, then the backup. */
export function MyWork() {
  usePageTitle('My work')
  const [progress] = useProgress()
  const levels = useMemo(() => loadLevels(), [])
  const totals = useMemo(
    () => ({ challenges: loadChallenges().length, cases: loadCases().length, expert: loadExpert().items.length }),
    [],
  )
  const [now] = useState(() => new Date())
  const best = personalBest(progress, levels, now)
  const stories = useMemo(() => withLegacy(progress), [progress])
  const [name, setName] = useState('')
  // null until the learner ticks something: then the first picks follow the saved list.
  const [picked, setPicked] = useState<LabStory[] | null>(null)
  const isPicked = (s: LabStory, i: number) => (picked === null ? i < FIRST_PICKS : picked.some((p) => same(p, s)))
  const toggle = (s: LabStory, i: number) => {
    const current = stories.filter(isPicked)
    setPicked(isPicked(s, i) ? current.filter((p) => !same(p, s)) : [...current, s])
  }
  const shown = stories.filter(isPicked)
  const doneLevels = levels.filter((l) => progress.completedLevels.includes(l.id))
  const empty = best.xp === 0 && best.badges.length === 0 && stories.length === 0
  const facts = [
    `${best.levelsDone} of ${best.levelsTotal} levels`,
    `${Math.min(best.challengesDone, totals.challenges)} of ${totals.challenges} challenges`,
    `${Math.min(best.casesDone, totals.cases)} of ${totals.cases} case studies`,
    ...(best.expertDone > 0 ? [`${Math.min(best.expertDone, totals.expert)} of ${totals.expert} expert questions`] : []),
  ]

  return (
    <div className={styles.page}>
      <div className={styles.screenOnly}>
        <h1 tabIndex={-1} className={styles.title}>My work</h1>
        <p className={styles.lede}>One page with your badges and best stories, to bring to an interview. You can also back up your progress here.</p>
      </div>

      <section aria-labelledby="sheet-h" className={styles.section}>
        <h2 id="sheet-h" className={`${styles.h2} ${styles.screenOnly}`}>Your summary</h2>
        {empty ? (
          <div className={styles.screenOnly}>
            <p className={styles.p}>There’s nothing to show yet. Finish a level or save a story in the Story Lab, then come back.</p>
            <Button variant="primary" as="a" href="#/levels">
              Go to the levels
            </Button>
          </div>
        ) : (
          <>
            <div className={`${styles.controls} ${styles.screenOnly}`}>
              <label htmlFor="work-name" className={styles.label}>Your name (optional)</label>
              <input
                id="work-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={80}
                className={styles.input}
                value={name}
                aria-describedby="work-name-note"
                onChange={(e) => setName(e.target.value)}
              />
              <p id="work-name-note" className={styles.note}>It goes on the page only. It isn’t saved or sent.</p>
              {stories.length > 0 && (
                <fieldset className={styles.picks}>
                  <legend className={styles.label}>Stories to include</legend>
                  <ul className={styles.pickList}>
                    {stories.map((s, i) => (
                      <li key={i}>
                        <label className={styles.pick}>
                          <input type="checkbox" className={styles.checkbox} checked={isPicked(s, i)} onChange={() => toggle(s, i)} />
                          <span>{s.story}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              )}
              <div className={styles.row}>
                <Button variant="primary" onClick={() => window.print()} describedBy="work-print-note">
                  Print or save as PDF
                </Button>
              </div>
              <p id="work-print-note" className={styles.note}>
                For a file, choose “Save as PDF” as the printer in the window that opens.
              </p>
            </div>

            <article aria-label="Your summary page" className={styles.sheet}>
              <header className={styles.sheetHead}>
                <p className={styles.sheetName}>{name.trim() || 'User story practice'}</p>
                <p className={styles.sheetMeta}>
                  {name.trim() ? 'User story practice at BA Quest Academy' : 'BA Quest Academy'}
                  {`, ${longDate(torontoDay(now))}`}
                </p>
                <p className={styles.sheetFacts}>{facts.join(' · ')}</p>
              </header>

              {doneLevels.length > 0 && (
                <section>
                  <h3 className={styles.h3}>Skills practised</h3>
                  <ul className={styles.skills}>
                    {doneLevels.map((l) => (
                      <li key={l.id}>{LEVEL_SKILLS[l.id]}</li>
                    ))}
                  </ul>
                </section>
              )}
              {best.badges.length > 0 && (
                <section>
                  <h3 className={styles.h3}>Badges</h3>
                  <ul className={styles.badges}>
                    {best.badges.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </section>
              )}
              {shown.length > 0 && (
                <section>
                  <h3 className={styles.h3}>Sample stories</h3>
                  {shown.map((s, i) => {
                    const lines = criteriaLines(s.criteria)
                    return (
                      <div key={i} className={styles.story}>
                        <p className={styles.storyText}>{s.story}</p>
                        {lines.length > 0 && (
                          <>
                            <p className={styles.critLabel}>Acceptance criteria</p>
                            <ul className={styles.crit}>
                              {lines.map((line, n) => (
                                <li key={n}>{line}</li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>
                    )
                  })}
                </section>
              )}
              <p className={styles.sheetFoot}>
                Practice work on fictional scenarios, not a certificate. abhinavkarir.github.io/ba-quest-academy
              </p>
            </article>
          </>
        )}
      </section>

      <div className={styles.screenOnly}>
        <BackupPanel />
      </div>
    </div>
  )
}

const same = (a: LabStory, b: LabStory) => a.story === b.story && a.criteria === b.criteria
