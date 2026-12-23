import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { checkCriteria, criteriaGate } from '../../coach/checkCriteria'
import { checkStory } from '../../coach/checkStory'
import { checkFit } from '../../coach/fit'
import { passes } from '../../coach/summary'
import type { Finding } from '../../coach/types'
import type { LevelTask } from '../../content/levels'
import type { Reference } from '../../content/schema'
import type { Outcome } from '../../progress/game'
import { useSound } from '../../sound/sound'
import { Button } from '../../ui'
import { CoachPanel } from '../practice/CoachPanel'
import { COACH_PAUSE_MS } from '../practice/pause'
import { showAdvice } from '../practice/showAdvice'
import { nextStep } from '../practice/tips'
import styles from './LessonPlayer.module.css'

export type PassCopy = { passed: string; done: string; stillDone: string }
const DEFAULT_COPY: PassCopy = { passed: 'Task passed.', done: 'Done earlier.', stillDone: 'Task done.' }

export type Draft = { story: string; criteria: string }

type Props = {
  task: LevelTask
  draft: Draft
  onDraft: (draft: Draft) => void
  /** The task is recorded as passed in progress (now or on an earlier visit). */
  done: boolean
  /** Records the pass; returns what it earned. Stable across renders. */
  onPass: (taskId: string) => Outcome
  refs: Reference[]
  /** Status wording; defaults suit a lesson task. */
  passCopy?: PassCopy
  /** Coach heading level: 3 under a lesson step's h2 (default); 2 straight under a page h1. */
  headingLevel?: 2 | 3
}

/**
 * One writing task: the story box (and criteria box), the live coach and the Check button.
 * The live coach display updates after a pause in typing; a pass is recorded only when the learner
 * presses Check my story. It passes with nothing firm or likely left and none of the task's
 * mustClear findings, and it has to be about the task (its `expect` ideas). A story+criteria task also
 * needs at least one sound Given/When/Then criterion: until then the criteria findings block too.
 */
export function TaskStep({
  task,
  draft,
  onDraft,
  done,
  onPass,
  refs,
  passCopy = DEFAULT_COPY,
  headingLevel = 3,
}: Props) {
  const uid = useId()
  const summaryId = `${uid}-coach`
  const { play } = useSound()
  const withCriteria = task.kind === 'story+criteria'
  const story = draft.story.trim()
  const criteria = draft.criteria.trim()
  const key = `${story}\u0000${criteria}`
  const blank = story === '' && criteria === ''

  const gate = useMemo<string[]>(() => (withCriteria ? criteriaGate(criteria) : []), [withCriteria, criteria])
  const storyFindings = useMemo(() => {
    const found = checkStory(story, { template: 'connextra-with-ends' })
    return [...found, ...checkFit(story, task.expect?.story, found, task.mustClear)]
  }, [story, task.expect, task.mustClear])
  const critFindings = useMemo(() => {
    if (!withCriteria) return []
    const found = checkCriteria(criteria)
    return [...found, ...checkFit(criteria, task.expect?.criteria, found, gate)]
  }, [criteria, withCriteria, task.expect, gate])
  const live = useMemo<Finding[]>(() => [...storyFindings, ...critFindings], [storyFindings, critFindings])

  // What blocks this task: its own gate, plus the criteria findings while no criterion is sound.
  const blocking = useMemo<string[]>(() => [...(task.mustClear ?? []), ...gate], [task.mustClear, gate])

  // Done on an earlier visit: shown as "Done earlier." instead of a new award.
  const [doneBefore] = useState(done)
  /** The last check that passed on this visit: XP it earned and whether hints were left. */
  const [passed, setPassed] = useState<{ gained: number; hints: boolean } | null>(null)
  // on a task done earlier, the starter's findings stay hidden until the first edit.
  const [edited, setEdited] = useState(false)
  const untouched =
    doneBefore && !edited && draft.story === (task.starter ?? '') && draft.criteria === ''
  const storyRef = useRef<HTMLTextAreaElement>(null)
  const critRef = useRef<HTMLTextAreaElement>(null)
  // Boxes marked aria-invalid by the last Check, until the learner edits them (B13).
  const [invalid, setInvalid] = useState({ story: false, criteria: false })

  // The starter is checked at once, so the coach shows what to fix from the first screen.
  const [shown, setShown] = useState<{ key: string; findings: Finding[] } | null>(() =>
    blank ? null : { key, findings: live },
  )
  // After a pause in typing, show the findings. Display only: nothing is recorded here.
  useEffect(() => {
    if (blank) return
    const t = setTimeout(() => setShown({ key, findings: live }), COACH_PAUSE_MS)
    return () => clearTimeout(t)
  }, [key, live, blank])

  // Blank text shows "waiting" unless the learner checked it (then the coach says what is missing).
  const display = blank && shown?.key !== key ? null : shown

  // A done task (earlier or on this visit) whose current text no longer passes: say it is done,
  // without claiming the coach found nothing.
  const doneButFailing =
    done && !untouched && display !== null && !passes(display.findings, blocking)

  // After a Check has rendered, bring what it said into view: the result, or the first thing to fix.
  const [checks, setChecks] = useState(0)
  const resultRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (checks === 0) return
    if (resultRef.current?.childElementCount) resultRef.current.scrollIntoView?.({ block: 'nearest' })
    else showAdvice(summaryId)
  }, [checks, summaryId])

  function check() {
    setChecks((n) => n + 1)
    setEdited(true)
    setShown({ key, findings: live })
    const storyFails = !passes(storyFindings, blocking)
    const critFails = withCriteria && !passes(critFindings, blocking)
    setInvalid({ story: storyFails, criteria: critFails })
    if (storyFails || critFails) {
      play('try-again')
      setPassed(null)
      // B12: start the learner at the first box that needs work; the coach summary describes it.
      const box = storyFails ? storyRef.current : critRef.current
      box?.focus()
      return
    }
    const outcome = onPass(task.id) // idempotent: a repeat earns nothing
    setPassed({ gained: outcome.xpGained, hints: live.length > 0 })
    play('correct')
  }

  const storyId = `${uid}-story`
  const critId = `${uid}-criteria`
  const critNoteId = `${uid}-crit-note`

  return (
    <div className={styles.task}>
      <p className={styles.prompt}>{task.prompt}</p>
      <div className={styles.input}>
        <label htmlFor={storyId} className={styles.inputLabel}>
          Your story
        </label>
        <textarea
          id={storyId}
          ref={storyRef}
          name="story"
          autoComplete="off"
          className={styles.field}
          rows={3}
          value={draft.story}
          aria-describedby={summaryId}
          aria-invalid={invalid.story || undefined}
          onChange={(e) => {
            setEdited(true)
            setPassed(null)
            setInvalid((cur) => ({ ...cur, story: false }))
            onDraft({ ...draft, story: e.target.value })
          }}
        />
      </div>
      {withCriteria && (
        <>
          <div className={styles.input}>
            <label htmlFor={critId} className={styles.inputLabel}>
              Acceptance criteria
            </label>
            <textarea
              id={critId}
              ref={critRef}
              name="criteria"
              autoComplete="off"
              className={`${styles.field} ${styles.crit}`}
              rows={4}
              value={draft.criteria}
              aria-describedby={criteria === '' ? `${critNoteId} ${summaryId}` : summaryId}
              aria-invalid={invalid.criteria || undefined}
              onChange={(e) => {
                setEdited(true)
                setPassed(null)
                setInvalid((cur) => ({ ...cur, criteria: false }))
                onDraft({ ...draft, criteria: e.target.value })
              }}
            />
          </div>
          {criteria === '' && (
            <p id={critNoteId} className={styles.note}>
              This task needs acceptance criteria.
            </p>
          )}
        </>
      )}
      <div className={styles.checkRow}>
        <Button variant="primary" onClick={check}>
          Check my story
        </Button>
      </div>
      <div role="status" ref={resultRef} className={styles.statusSlot}>
        {passed ? (
          <div className={styles.ok}>
            {passed.gained > 0 && <span className={styles.xp}>+{passed.gained}</span>}
            <div>
              <strong>{passCopy.passed}</strong>
              <p className={styles.okSmall}>
                {passed.hints
                  ? 'Nothing left that blocks you. The hints below are still worth a look.'
                  : 'The structure is right. Read it once more: is it what this person needs?'}
              </p>
            </div>
          </div>
        ) : doneButFailing ? (
          <div className={styles.ok}>
            <strong>{passCopy.stillDone}</strong>
          </div>
        ) : doneBefore ? (
          <div className={styles.ok}>
            <strong>{passCopy.done}</strong>
          </div>
        ) : null}
      </div>
      <CoachPanel
        findings={display?.findings ?? []}
        refs={refs}
        checked={display !== null}
        compact
        firmLabel="Fix this to continue"
        message={untouched ? 'Coach: edit your story to check it again' : undefined}
        mustClear={blocking}
        summaryId={summaryId}
        tip={withCriteria ? nextStep(criteria) : undefined}
        headingLevel={headingLevel}
        plain
        className={styles.coach}
      />
    </div>
  )
}
