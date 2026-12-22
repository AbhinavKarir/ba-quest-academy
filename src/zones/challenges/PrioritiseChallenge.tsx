import { useEffect, useId, useRef, useState } from 'react'
import type { PrioritiseChallenge as PrioritiseChallengeData } from '../../content/challenges'
import { XP } from '../../progress/game'
import { useSound } from '../../sound/sound'
import { Button, Panel } from '../../ui'
import { useAnnounce } from '../../ui/useCopy'
import { usePageTitle } from '../../layout/usePageTitle'
import { ChallengeLinks } from './ChallengeLinks'
import { PRIORITIES, checkPriorities, mustPoints, type PrioritiseResult, type Priority } from './rules'
import { useChallengePass } from './useChallengePass'
import styles from './Challenges.module.css'
import prio from './Prioritise.module.css'
import options from '../../ui/Options.module.css'

type Result = (PrioritiseResult & { attempt: number }) | { kind: 'passed'; xp: number }

const MOSCOW = "Must: cannot go without it this time. Should: important but can wait. Could: nice to have. Won’t: not this time."

/**
 * Prioritise the backlog: a MoSCoW radio group per item, a running Musts meter against the
 * capacity, and Check. Musts over capacity are reported with by how much; a required item that is
 * not Must is reported next; otherwise pass (+15 once) and show why each essential item is a Must.
 */
export function PrioritiseChallenge({ challenge }: { challenge: PrioritiseChallengeData }) {
  usePageTitle(challenge.title)
  const uid = useId()
  const { play } = useSound()
  const { pass, badge } = useChallengePass()
  const [choices, setChoices] = useState<Partial<Record<string, Priority>>>({})
  const [result, setResult] = useState<Result | null>(null)
  const [attempts, setAttempts] = useState(0)
  const statusRef = useRef<HTMLDivElement>(null)
  const hintId = `${uid}-hint`

  const passed = result?.kind === 'passed'
  const sum = mustPoints(challenge, choices)
  const over = sum > challenge.capacity
  // L15: the meter is plain text; a status line speaks only when the Musts cross capacity.
  const capacityNote = useAnnounce()
  const wasOver = useRef(over)
  const announceCapacity = capacityNote.announce
  useEffect(() => {
    if (wasOver.current === over) return
    wasOver.current = over
    announceCapacity(
      over ? `Musts are over capacity by ${sum - challenge.capacity} points.` : 'Musts are back within capacity.',
    )
  }, [over, sum, challenge.capacity, announceCapacity])
  const allChosen = challenge.items.every((i) => choices[i.id])

  // Check goes away once passed, so move focus to the result.
  useEffect(() => {
    if (passed) statusRef.current?.focus()
  }, [passed])

  function choose(id: string, p: Priority) {
    if (passed) return
    setChoices((c) => ({ ...c, [id]: p }))
    setResult(null)
  }

  function check() {
    if (passed || !allChosen) return
    const r = checkPriorities(challenge, choices)
    if (r.kind === 'pass') {
      const xp = pass(challenge.id).xpGained
      play('correct')
      setResult({ kind: 'passed', xp })
    } else {
      play('try-again')
      setResult({ ...r, attempt: attempts + 1 })
      setAttempts(attempts + 1)
    }
  }

  return (
    <div className={styles.page}>
      <p className={styles.label}>
        Prioritise the backlog <span className={styles.sample}>Fictional sample scenario.</span>
      </p>
      <h1 tabIndex={-1} className={styles.title}>{challenge.title}</h1>

      <Panel className={`${styles.card} ${prio.briefBox}`}>
        <p className={prio.brief}>{challenge.brief}</p>
        <p className={prio.moscow}>{MOSCOW}</p>
        <p className={prio.capacity}>{`Capacity: ${challenge.capacity} points.`}</p>
      </Panel>

      <div className={prio.meterBox}>
        <p className={prio.meterText} data-testid="prioritise-meter">
          {`Musts: ${sum} of ${challenge.capacity} points.${over ? ` ${sum - challenge.capacity} over.` : ''}`}
        </p>
        <p role="status" className={prio.capacityNote} data-testid="prioritise-capacity">
          {capacityNote.status}
        </p>
        <div className={prio.track} aria-hidden="true">
          <div
            className={`${prio.fill} ${over ? prio.fillOver : ''}`}
            style={{ transform: `scaleX(${Math.min(sum / challenge.capacity, 1)})` }}
          />
        </div>
      </div>

      <div className={prio.items}>
        {challenge.items.map((item) => {
          const choice = choices[item.id]
          return (
            <fieldset key={item.id} className={prio.item} disabled={passed}>
              <legend className={prio.legend}>
                {item.text} <span className={prio.points}>{`(${item.points} points)`}</span>
              </legend>
              <div className={prio.choices}>
                {PRIORITIES.map((p) => {
                  const id = `${uid}-${item.id}-${p.id}`
                  return (
                    <label key={p.id} htmlFor={id} className={prio.choice}>
                      <input
                        id={id}
                        type="radio"
                        name={`${uid}-${item.id}`}
                        value={p.id}
                        checked={choice === p.id}
                        onChange={() => choose(item.id, p.id)}
                        className={options.radio}
                      />
                      <span>{p.label}</span>
                    </label>
                  )
                })}
              </div>
              {passed && choice === 'must' && item.mustReason && (
                <p className={prio.reason}>{item.mustReason}</p>
              )}
            </fieldset>
          )
        })}
      </div>

      <div role="status" ref={statusRef} tabIndex={-1} className={`${styles.status} ${prio.status}`} data-testid="prioritise-status">
        {result?.kind === 'over' && (
          <p key={result.attempt} className={styles.badText}>
            <strong>Not quite.</strong>{' '}
            {`Musts exceed capacity by ${result.by} ${result.by === 1 ? 'point' : 'points'}.`}
          </p>
        )}
        {result?.kind === 'missing' && (
          <p key={result.attempt} className={styles.badText}>
            <strong>Not quite.</strong> Something the brief says is essential isn’t a Must.
          </p>
        )}
        {result?.kind === 'passed' && (
          <>
            <p className={styles.okText}>
              <strong>Correct.</strong>
              {result.xp > 0 && <span className={styles.xp}>{`+${XP.challenge}`}</span>}
            </p>
            <p className={styles.explain}>{challenge.explain}</p>
          </>
        )}
      </div>

      <div role="status" className={styles.badgeSlot}>
        {passed && badge && (
          <p className={styles.badge}>
            <strong>{`Badge earned: ${badge.name}`}</strong> {badge.reason}
          </p>
        )}
      </div>

      {!passed && (
        <div className={styles.actions}>
          <Button variant="primary" disabled={!allChosen} describedBy={allChosen ? undefined : hintId} onClick={check}>
            Check
          </Button>
          {!allChosen && (
            <p id={hintId} className={styles.hint}>
              Give every item a priority to check.
            </p>
          )}
        </div>
      )}
      <ChallengeLinks kind="prioritise" id={challenge.id} />
    </div>
  )
}
