import { useEffect, useId, useRef, useState } from 'react'
import type { SpotChallenge as SpotChallengeData } from '../../content/challenges'
import { XP } from '../../progress/game'
import { useSound } from '../../sound/sound'
import { Button, Panel } from '../../ui'
import { usePageTitle } from '../../layout/usePageTitle'
import { ChallengeLinks } from './ChallengeLinks'
import { useChallengePass } from './useChallengePass'
import styles from './Challenges.module.css'
import options from '../../ui/Options.module.css'

type Result = { correct: boolean; xpGained: number; afterReveal: boolean }

/**
 * Spot the problem: one story, pick the main problem, Check. A correct first answer passes (+15 once).
 * A wrong answer tags the correct one, so a later correct answer this visit records nothing.
 */
export function SpotChallenge({ challenge }: { challenge: SpotChallengeData }) {
  usePageTitle(challenge.title)
  const uid = useId()
  const { play } = useSound()
  const { pass, badge } = useChallengePass()
  const [choice, setChoice] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  // Component state only: set once a wrong check has tagged the correct answer this visit.
  const [revealed, setRevealed] = useState(false)
  const statusRef = useRef<HTMLDivElement>(null)
  const groupRef = useRef<HTMLFieldSetElement>(null)
  const retried = useRef(false)
  const hintId = `${uid}-hint`

  // The Check button goes away once checked, so move focus to the result. After Try again the
  // answers are open again: focus goes to the first one, not the Check button that waits for a choice (B11).
  const hasResult = result !== null
  useEffect(() => {
    if (hasResult) statusRef.current?.focus()
    else if (retried.current) {
      retried.current = false
      groupRef.current?.querySelector('input')?.focus()
    }
  }, [hasResult])

  function check() {
    if (!choice || result) return
    const correct = choice === challenge.answer
    let xpGained = 0
    if (correct && !revealed) {
      xpGained = pass(challenge.id).xpGained
    }
    play(correct ? 'correct' : 'try-again')
    if (!correct) setRevealed(true)
    setResult({ correct, xpGained, afterReveal: correct && revealed })
  }

  function tryAgain() {
    retried.current = true
    setResult(null)
    setChoice(null)
  }

  return (
    <div className={styles.page}>
      <p className={styles.label}>
        Spot the problem <span className={styles.sample}>Fictional sample scenario.</span>
      </p>
      <h1 tabIndex={-1} className={styles.title}>{challenge.title}</h1>
      <Panel className={styles.card}>
        <p className={styles.story}>{challenge.story}</p>
        {challenge.criteria && <p className={styles.criteria}>{challenge.criteria}</p>}
        <fieldset ref={groupRef} className={styles.group} disabled={hasResult}>
          <legend className={styles.legend}>What is the main problem, if any?</legend>
          {challenge.options.map((o) => {
            const id = `${uid}-${o.id}`
            const isRight = hasResult && o.id === challenge.answer
            const isWrong = hasResult && choice === o.id && o.id !== challenge.answer
            const cls = [options.option, isRight ? options.right : '', isWrong ? options.wrong : '']
              .filter(Boolean)
              .join(' ')
            return (
              <label key={o.id} htmlFor={id} className={cls}>
                <input
                  id={id}
                  type="radio"
                  name={`${uid}-choice`}
                  value={o.id}
                  checked={choice === o.id}
                  onChange={() => setChoice(o.id)}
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
                {result.afterReveal && ' No XP because the answer was shown.'}
                {result.xpGained > 0 && <span className={styles.xp}>{`+${XP.challenge}`}</span>}
              </p>
              <p className={styles.explain}>{challenge.explain}</p>
            </>
          )}
        </div>

        <div role="status" className={styles.badgeSlot}>
          {result?.correct && !result.afterReveal && badge && (
            <p className={styles.badge}>
              <strong>{`Badge earned: ${badge.name}`}</strong> {badge.reason}
            </p>
          )}
        </div>

        <div className={styles.actions}>
          {result ? (
            !result.correct && (
              <Button variant="primary" onClick={tryAgain}>
                Try again
              </Button>
            )
          ) : (
            <>
              <Button
                variant="primary"
                disabled={!choice}
                describedBy={choice ? undefined : hintId}
                onClick={check}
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
      <ChallengeLinks kind="spot" id={challenge.id} />
    </div>
  )
}
