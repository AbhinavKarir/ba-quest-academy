import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { loadExpert } from '../../content/levels'
import { answerExpert, XP, type Outcome } from '../../progress/game'
import { useProgress } from '../../progress/useProgress'
import { useSound } from '../../sound/sound'
import { Button, Panel } from '../../ui'
import { usePageTitle } from '../../layout/usePageTitle'
import styles from './ExpertMode.module.css'
import options from '../../ui/Options.module.css'

type Checked = { correct: boolean; xpGained: number }

/** `/levels/expert`: spot the defect in a hand-written mini-backlog, one story at a time. */
export function ExpertMode() {
  usePageTitle('Expert mode')
  const uid = useId()
  const expert = useMemo(() => loadExpert(), [])
  const items = expert.items
  const total = items.length
  const [progress, update] = useProgress()
  const { play } = useSound()

  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState<Record<string, Checked>>({})
  const [finished, setFinished] = useState(false)
  const [badge, setBadge] = useState<Outcome['badgeEarned']>(null)
  /** Items that were already done before this run started (kept across "Start again" only via progress). */
  const [doneBefore, setDoneBefore] = useState<string[]>(() => progress.expertDone)

  const item = items[index]
  const result = checked[item.id]
  const choice = picked[item.id]
  const hintId = `${uid}-hint`
  const rightThisRun = items.filter((i) => checked[i.id]?.correct).length

  const statusRef = useRef<HTMLDivElement>(null)
  const h2Ref = useRef<HTMLHeadingElement>(null)
  const shownBefore = useRef<{ index: number; finished: boolean } | null>(null)

  // Compare with the last values (not a "mounted" flag) so StrictMode's second effect run does not focus.
  useEffect(() => {
    const prev = shownBefore.current
    shownBefore.current = { index, finished }
    if (prev === null) return
    if (prev.index === index && prev.finished === finished) return
    h2Ref.current?.focus()
  }, [index, finished])

  // The Check button unmounts once checked, so move focus to the result.
  const hasResult = result !== undefined
  useEffect(() => {
    if (hasResult) statusRef.current?.focus()
  }, [hasResult, index])

  function handleCheck() {
    if (!choice || result) return
    const correct = choice === item.answer
    const box: { outcome?: Outcome } = {}
    update((p) => {
      box.outcome = answerExpert(p, item.id, correct, expert, new Date())
      return box.outcome.progress
    })
    const outcome = box.outcome!
    setChecked((c) => ({ ...c, [item.id]: { correct, xpGained: outcome.xpGained } }))
    if (outcome.xpGained > 0) play('correct')
    if (outcome.badgeEarned) {
      setBadge(outcome.badgeEarned)
      play('badge')
    }
  }

  function handleNext() {
    if (index === total - 1) setFinished(true)
    else setIndex(index + 1)
  }

  function handleRestart() {
    setPicked({})
    setChecked({})
    setBadge(null)
    setDoneBefore(progress.expertDone)
    setIndex(0)
    setFinished(false)
  }

  const doneInTotal = items.filter((i) => progress.expertDone.includes(i.id)).length

  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className={styles.title}>Expert mode</h1>
      <p className={styles.intro}>{expert.intro}</p>
      <p className={styles.note}>Fictional sample backlog. The coach does not check these.</p>

      <section aria-labelledby={`${uid}-backlog`} className={styles.section}>
        <h2 id={`${uid}-backlog`} className={styles.h2}>
          The backlog
        </h2>
        <ol aria-labelledby={`${uid}-backlog`} className={styles.backlog}>
          {items.map((it) => (
            <li key={it.id} className={styles.backlogItem}>
              <span>{it.story}</span>
              {progress.expertDone.includes(it.id) && <span className={styles.doneTag}>Done</span>}
            </li>
          ))}
        </ol>
      </section>

      {finished ? (
        <Panel as="section" className={styles.score}>
          <h2 ref={h2Ref} tabIndex={-1} className={`${styles.h2} ${styles.focusable}`}>
            Your score
          </h2>
          <p className={styles.big}>{`You got ${rightThisRun} of ${total} right.`}</p>
          <p className={styles.body}>{`Done in total: ${doneInTotal} of ${total}.`}</p>
          {badge && (
            <p className={styles.body}>
              <strong>{`Badge earned: ${badge.name}`}</strong> {badge.reason}
            </p>
          )}
          <div className={styles.actions}>
            <Button variant="primary" onClick={handleRestart}>
              Start again
            </Button>
            <Button variant="secondary" as="a" href="#/levels">
              Back to your quest
            </Button>
          </div>
        </Panel>
      ) : (
        <section aria-labelledby={`${uid}-story`} className={styles.section}>
          <h2 id={`${uid}-story`} ref={h2Ref} tabIndex={-1} className={`${styles.h2} ${styles.focusable}`}>
            {`Story ${index + 1} of ${total}`}
          </h2>
          {doneBefore.includes(item.id) && <p className={styles.earlier}>Done earlier.</p>}
          <Panel className={styles.card}>
            <p className={styles.story}>{item.story}</p>
            <fieldset className={styles.group} disabled={hasResult}>
              <legend className={styles.legend}>What is the main defect, if any?</legend>
              {item.options.map((o) => {
                const id = `${uid}-${item.id}-${o.id}`
                const isRight = hasResult && o.id === item.answer
                const isWrong = hasResult && choice === o.id && o.id !== item.answer
                const cls = [options.option, isRight ? options.right : '', isWrong ? options.wrong : '']
                  .filter(Boolean)
                  .join(' ')
                return (
                  <label key={o.id} htmlFor={id} className={cls}>
                    <input
                      id={id}
                      type="radio"
                      name={`${uid}-${item.id}`}
                      value={o.id}
                      checked={choice === o.id}
                      onChange={() => setPicked((p) => ({ ...p, [item.id]: o.id }))}
                      className={options.radio}
                    />
                    <span>{o.text}</span>
                    {isRight && <span className={options.tag}>Correct answer</span>}
                    {isWrong && <span className={options.tag}>Your answer</span>}
                  </label>
                )
              })}
            </fieldset>

            <div role="status" ref={statusRef} tabIndex={-1} className={styles.status}>
              {result && (
                <>
                  <p className={result.correct ? styles.okText : styles.badText}>
                    <strong>{result.correct ? 'Correct.' : 'Not quite.'}</strong>
                    {result.xpGained > 0 && <span className={styles.xp}>{`+${XP.expert}`}</span>}
                  </p>
                  <p className={styles.explain}>{item.explain}</p>
                </>
              )}
            </div>

            <div className={styles.actions}>
              {result ? (
                <Button variant="primary" onClick={handleNext}>
                  {index === total - 1 ? 'See your score' : 'Next'}
                </Button>
              ) : (
                <>
                  <Button
                    variant="primary"
                    disabled={!choice}
                    describedBy={choice ? undefined : hintId}
                    onClick={handleCheck}
                  >
                    Check
                  </Button>
                  {!choice && (
                    <p id={hintId} className={styles.hint}>
                      Choose an answer to check.
                    </p>
                  )}
                </>
              )}
            </div>
          </Panel>
        </section>
      )}
    </div>
  )
}
