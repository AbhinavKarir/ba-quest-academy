import { useEffect, useId, useRef, useState } from 'react'
import type { QuizQuestion } from '../../content/levels'
import { Button, Panel } from '../../ui'
import styles from './Quiz.module.css'
import options from '../../ui/Options.module.css'
import { shuffle } from './shuffle'

type Props = {
  questions: readonly QuizQuestion[]
  onPass: () => void
  onFail?: () => void
  /** Random source for the option order and retries. Tests pass a deterministic one. */
  rand?: () => number
}

/** A retry draws again (up to this many times) while every question keeps its option order. */
const MAX_RESHUFFLES = 20

const optionOrder = (q: QuizQuestion) => q.options.map((o) => o.id).join('|')

/** True when at least one question shows its options in a different order than before. */
function orderChanged(prev: readonly QuizQuestion[], next: readonly QuizQuestion[]): boolean {
  const before = new Map(prev.map((q) => [q.id, optionOrder(q)]))
  return next.some((q) => before.get(q.id) !== optionOrder(q))
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

export function Quiz({ questions, onPass, onFail, rand = Math.random }: Props) {
  const uid = useId()
  const total = questions.length
  const needed = Math.ceil((total * 2) / 3)
  // First render keeps the questions in the author's order but shuffles each one's options,
  // so the authored position of the answer gives nothing away.
  const [shown, setShown] = useState<QuizQuestion[]>(() =>
    questions.map((q) => ({ ...q, options: shuffle(q.options, rand) })),
  )
  const [attempt, setAttempt] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [score, setScore] = useState<number | null>(null)
  const firstLegend = useRef<HTMLLegendElement>(null)
  const justRetried = useRef(false)
  const statusRef = useRef<HTMLDivElement>(null)

  const checked = score !== null
  const allAnswered = shown.every((q) => answers[q.id] !== undefined)
  const passed = checked && score >= needed
  const hintId = `${uid}-hint`

  useEffect(() => {
    if (justRetried.current) {
      justRetried.current = false
      firstLegend.current?.focus()
    }
  }, [attempt])

  useEffect(() => {
    // The Check button unmounts once checked, so move focus to the results.
    if (score !== null) statusRef.current?.focus()
  }, [score])

  function handleCheck() {
    if (checked) return
    const result = shown.filter((q) => answers[q.id] === q.answer).length
    setScore(result)
    if (result >= needed) onPass()
    else onFail?.()
  }

  function handleRetry() {
    const draw = () => shuffle(questions, rand).map((q) => ({ ...q, options: shuffle(q.options, rand) }))
    let next = draw()
    for (let i = 1; i < MAX_RESHUFFLES && !orderChanged(shown, next); i++) next = draw()
    setShown(next)
    setAnswers({})
    setScore(null)
    justRetried.current = true
    setAttempt((a) => a + 1)
  }

  return (
    <Panel className={styles.quiz}>
      {shown.map((q, qi) => {
        const picked = answers[q.id]
        const right = picked === q.answer
        return (
          <fieldset key={`${attempt}-${q.id}`} className={styles.question} disabled={checked}>
            <legend ref={qi === 0 ? firstLegend : undefined} tabIndex={-1} className={styles.legend}>
              {qi + 1}. {q.prompt}
            </legend>
            {q.options.map((o) => {
              const id = `${uid}-${attempt}-${q.id}-${o.id}`
              const isRight = checked && o.id === q.answer
              const isWrong = checked && picked === o.id && !right
              const cls = [options.option, isRight ? options.right : '', isWrong ? options.wrong : '']
                .filter(Boolean)
                .join(' ')
              return (
                <label key={o.id} htmlFor={id} className={cls}>
                  <input
                    id={id}
                    type="radio"
                    name={`${uid}-${attempt}-${q.id}`}
                    value={o.id}
                    checked={picked === o.id}
                    onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))}
                    className={options.radio}
                  />
                  <span>{o.text}</span>
                  {isRight && <span className={options.tag}>Correct answer</span>}
                  {isWrong && <span className={options.tag}>Your answer</span>}
                </label>
              )
            })}
            {checked && (
              <div className={styles.feedback}>
                <p className={right ? styles.okText : styles.badText}>
                  <strong>{right ? 'Correct.' : 'Not quite.'}</strong>
                </p>
                {!right && <p className={styles.explain}>{q.explain}</p>}
              </div>
            )}
          </fieldset>
        )
      })}

      <div role="status" ref={statusRef} tabIndex={-1} className={styles.status}>
        {checked && (passed ? `You passed: ${score} of ${total}.` : `${score} of ${total}. You need ${needed} to pass.`)}
      </div>

      <div className={styles.actions}>
        {!checked && (
          <>
            <Button
              variant="primary"
              disabled={!allAnswered}
              describedBy={allAnswered ? undefined : hintId}
              onClick={handleCheck}
            >
              Check answers
            </Button>
            {!allAnswered && (
              <p id={hintId} className={styles.hint}>
                Answer all {WORDS[total] ?? total} questions to check.
              </p>
            )}
          </>
        )}
        {checked && !passed && (
          <Button variant="primary" onClick={handleRetry}>
            Try again
          </Button>
        )}
      </div>
    </Panel>
  )
}
