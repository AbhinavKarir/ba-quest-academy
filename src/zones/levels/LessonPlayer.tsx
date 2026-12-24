import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { loadLevels, type Level } from '../../content/levels'
import { loadReferences } from '../../content/load'
import { usePageTitle } from '../../layout/usePageTitle'
import { loadDraft, useDraftAutosave, usePruneDrafts } from '../../progress/drafts'
import { isUnlocked, nextLevel, passQuiz, passTask, XP, type Outcome } from '../../progress/game'
import type { Progress } from '../../progress/store'
import { useProgress } from '../../progress/useProgress'
import { useSound } from '../../sound/sound'
import { Button, Panel, SourceLink, UnlockDialog } from '../../ui'
import { NotFound } from '../placeholder/Placeholder'
import styles from './LessonPlayer.module.css'
import { Quiz } from './Quiz'
import { sourceLabel } from './sourceLabel'
import { TaskStep, type Draft } from './TaskStep'

type Step =
  | { kind: 'lesson' }
  | { kind: 'examples' }
  | { kind: 'task'; index: number }
  | { kind: 'research' }
  | { kind: 'quiz' }

const TASK_NOTE = 'Continue unlocks when your story passes the check.'

/** A lesson task's draft key in the progress save. */
const draftKey = (levelId: string, taskId: string) => `task:${levelId}:${taskId}`
const QUIZ_NOTE = 'Continue unlocks when you pass the quiz.'

function stepsOf(level: Level): Step[] {
  return [
    { kind: 'lesson' },
    { kind: 'examples' },
    ...level.tasks.map((_, index): Step => ({ kind: 'task', index })),
    { kind: 'research' },
    { kind: 'quiz' },
  ]
}

function stepTitle(step: Step, taskCount: number): string {
  switch (step.kind) {
    case 'lesson':
      return 'Lesson'
    case 'examples':
      return 'Good and bad examples'
    case 'task':
      return `Your task ${step.index + 1} of ${taskCount}`
    case 'research':
      return 'Research says'
    case 'quiz':
      return 'Quiz'
  }
}

/** `/levels/:id`: unknown ids get the not-found page, locked levels a pointer to the next open one. */
export function LessonPlayer() {
  const { id = '' } = useParams()
  const levels = useMemo(() => loadLevels(), [])
  const [progress, update] = useProgress()
  // Drafts for levels or tasks no longer in the content are dropped.
  usePruneDrafts('task:', () => levels.flatMap((l) => l.tasks.map((t) => draftKey(l.id, t.id))))
  const level = levels.find((l) => l.id === id)
  if (!level) return <NotFound />
  if (!isUnlocked(levels, progress, level.id)) return <Locked levels={levels} level={level} progress={progress} />
  // key: a new level starts again at step 1 with fresh drafts. Moving to another level (the unlock
  // dialog's Start) changes the route, so the Shell moves focus to the new title.
  return <Player key={level.id} levels={levels} level={level} progress={progress} update={update} />
}

function Locked({ levels, level, progress }: { levels: Level[]; level: Level; progress: Progress }) {
  usePageTitle(`Level ${level.n}: ${level.title} (locked)`)
  const prev = levels.find((l) => l.n === level.n - 1)
  const open = nextLevel(levels, progress)
  return (
    <div className={styles.lockedPage}>
      <Panel className={styles.locked}>
        <h1 tabIndex={-1} className={styles.lockedTitle}>{`Level ${level.n}: ${level.title} is locked.`}</h1>
        {prev && <p className={styles.lockedText}>{`Finish Level ${prev.n}: ${prev.title} first.`}</p>}
        {open && prev && open.id !== prev.id && (
          <p className={styles.lockedText}>{`Your next open level is Level ${open.n}.`}</p>
        )}
        <div className={styles.actions}>
          {open ? (
            <Button variant="primary" as="a" href={`#/levels/${open.id}`}>
              {`Go to Level ${open.n}`}
            </Button>
          ) : (
            <Button variant="secondary" as="a" href="#/levels">
              Back to your quest
            </Button>
          )}
        </div>
      </Panel>
    </div>
  )
}

type PlayerProps = {
  levels: Level[]
  level: Level
  progress: Progress
  update: (fn: (p: Progress) => Progress) => void
}

/** The badge sound follows the unlock sound by this much, so the two do not play on top of each other. */
const BADGE_DELAY_MS = 600

function Player({ levels, level, progress, update }: PlayerProps) {
  usePageTitle(`Level ${level.n}: ${level.title}`)
  const uid = useId()
  const navigate = useNavigate()
  const { play } = useSound()
  const refs = useMemo(() => loadReferences(), [])
  const steps = useMemo(() => stepsOf(level), [level])
  const total = steps.length
  const [stepIndex, setStepIndex] = useState(0)
  const step = steps[stepIndex]
  // Each task starts from its saved draft, or its starter.
  const starters = useMemo<Record<string, Draft>>(
    () => Object.fromEntries(level.tasks.map((t) => [draftKey(level.id, t.id), { story: t.starter ?? '', criteria: '' }])),
    [level],
  )
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(Object.entries(starters).map(([key, d]) => [key, loadDraft(key) ?? d])),
  )
  const { clear: clearDrafts } = useDraftAutosave(drafts, starters)
  /** Set when a pass completed the level; Continue then plays the unlock and opens the dialog or panel. */
  const [pending, setPending] = useState<{ badge: Outcome['badgeEarned'] } | null>(null)
  const [finished, setFinished] = useState<{ badge: Outcome['badgeEarned'] } | null>(null)
  const [quizOutcome, setQuizOutcome] = useState<Outcome | null>(null)

  const state = progress.levels[level.id]
  const quizDone = state?.quizPassed ?? false
  const next = levels.find((l) => l.n === level.n + 1) ?? null
  const levelXp = level.tasks.length * XP.task + XP.quiz

  const allDone = finished !== null && next === null
  const h2Ref = useRef<HTMLHeadingElement>(null)
  const badgeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(badgeTimer.current), [])
  const shownBefore = useRef<{ stepIndex: number; allDone: boolean } | null>(null)

  // Moving between steps (or to the completion panel) moves focus to the new heading. Comparing
  // with the last values (not a "mounted" flag) keeps StrictMode's second effect run from focusing.
  useEffect(() => {
    const prev = shownBefore.current
    shownBefore.current = { stepIndex, allDone }
    // First render: the Shell handles focus for a route change; a plain first load leaves it alone.
    if (prev === null) return
    if (prev.stepIndex === stepIndex && prev.allDone === allDone) return
    h2Ref.current?.focus()
    // The unlock dialog moves focus itself; only the final panel replaces the step.
  }, [stepIndex, allDone])

  /** Runs a pass inside update() so it applies to the latest saved progress, and returns its outcome. */
  const award = useCallback(
    (pass: (p: Progress) => Outcome): Outcome => {
      const box: { outcome?: Outcome } = {}
      update((p) => {
        box.outcome = pass(p)
        return box.outcome.progress
      })
      const outcome = box.outcome!
      if (outcome.levelCompleted) setPending({ badge: outcome.badgeEarned })
      return outcome
    },
    [update],
  )

  const onTaskPass = useCallback(
    (taskId: string) => {
      clearDrafts([draftKey(level.id, taskId)])
      return award((p) => passTask(levels, p, level.id, taskId, new Date()))
    },
    [award, levels, level.id, clearDrafts],
  )

  const onQuizPass = () => {
    const outcome = award((p) => passQuiz(levels, p, level.id, new Date()))
    setQuizOutcome(outcome)
    play('correct')
  }

  const finish = () => {
    if (!pending) return
    play('unlock')
    if (pending.badge) {
      clearTimeout(badgeTimer.current)
      badgeTimer.current = setTimeout(() => play('badge'), BADGE_DELAY_MS)
    }
    setFinished(pending)
    setPending(null)
  }

  const task = step.kind === 'task' ? level.tasks[step.index] : null
  const taskDone = task ? (state?.tasksDone.includes(task.id) ?? false) : false
  const canContinue = step.kind === 'task' ? taskDone : step.kind === 'quiz' ? quizDone : true
  const noteId = `${uid}-continue-note`
  const note = step.kind === 'task' ? TASK_NOTE : step.kind === 'quiz' ? QUIZ_NOTE : null

  const onContinue = () => {
    if (pending) return finish()
    if (step.kind === 'quiz') return navigate('/levels')
    setStepIndex((i) => Math.min(i + 1, total - 1))
  }

  const shownStep = allDone ? total : stepIndex + 1

  return (
    <div className={styles.player}>
      <div className={styles.top}>
        <a className={styles.exit} href="#/levels">
          Exit
        </a>
        <div
          className={styles.bar}
          role="progressbar"
          aria-label="Lesson progress"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={shownStep}
        >
          <i style={{ transform: `scaleX(${shownStep / total})` }} />
        </div>
        <span className={styles.stepLabel}>{`Step ${shownStep} of ${total}`}</span>
      </div>

      <div className={styles.content}>
        <h1 tabIndex={-1} className={styles.title}>{`Level ${level.n}: ${level.title}`}</h1>
        <p className={styles.scenario}>{`Fictional sample scenario: ${level.scenario}.`}</p>

        {allDone ? (
          <Panel as="section" className={styles.done}>
            <h2 ref={h2Ref} tabIndex={-1} className={styles.h2}>
              You finished all seven levels.
            </h2>
            {finished.badge && (
              <p className={styles.body}>
                <strong>{`Badge earned: ${finished.badge.name}`}</strong> {finished.badge.reason}
              </p>
            )}
            <div className={styles.actions}>
              <Button variant="primary" as="a" href="#/levels/expert">
                Try expert mode
              </Button>
              <Button variant="secondary" as="a" href="#/my-work">
                Print your summary
              </Button>
              <Button variant="secondary" as="a" href="#/levels">
                Back to your quest
              </Button>
            </div>
          </Panel>
        ) : (
          <section aria-labelledby={`${uid}-h2`}>
            <h2 id={`${uid}-h2`} ref={h2Ref} tabIndex={-1} className={styles.h2}>
              {stepTitle(step, level.tasks.length)}
            </h2>

            {step.kind === 'lesson' && (
              <>
                {level.lesson.map((para) => (
                  <p key={para} className={styles.reading}>
                    {para}
                  </p>
                ))}
                {level.lessonSources && (
                  <p className={styles.sources}>
                    {'Sources: '}
                    {level.lessonSources.map((sid, i) => {
                      const ref = refs.find((r) => r.id === sid)
                      if (!ref) return null
                      return (
                        <span key={sid}>
                          {i > 0 && '; '}
                          <SourceLink reference={ref}>{sourceLabel(ref.apa)}</SourceLink>
                        </span>
                      )
                    })}
                  </p>
                )}
              </>
            )}

            {step.kind === 'examples' && (
              <div className={styles.examples}>
                {(['good', 'bad'] as const).map((which) => {
                  const ex = level.examples[which]
                  return (
                    <Panel key={which} className={styles.example}>
                      <span className={which === 'good' ? styles.works : styles.needsWork}>
                        {which === 'good' ? 'Works' : 'Needs work'}
                      </span>
                      <p className={styles.exampleStory}>{ex.story}</p>
                      {ex.criteria && <p className={styles.exampleCriteria}>{ex.criteria}</p>}
                      <p className={styles.why}>{ex.why}</p>
                    </Panel>
                  )
                })}
              </div>
            )}

            {step.kind === 'task' && task && (
              <TaskStep
                key={task.id}
                task={task}
                draft={drafts[draftKey(level.id, task.id)]}
                onDraft={(d) => setDrafts((all) => ({ ...all, [draftKey(level.id, task.id)]: d }))}
                done={taskDone}
                onPass={onTaskPass}
                refs={refs}
              />
            )}

            {step.kind === 'research' && (
              <Panel className={styles.research}>
                <p className={styles.reading}>{level.research.text}</p>
                {(() => {
                  const ref = refs.find((r) => r.id === level.research.sourceId)
                  return ref ? (
                    <p className={styles.sources}>
                      <SourceLink reference={ref}>Source</SourceLink>
                    </p>
                  ) : null
                })()}
              </Panel>
            )}

            {step.kind === 'quiz' && (
              <>
                {quizDone && quizOutcome === null && (
                  <p className={styles.note}>You passed this quiz earlier.</p>
                )}
                <Quiz key={level.id} questions={level.quiz} onPass={onQuizPass} onFail={() => play('try-again')} />
                {/* Rendered empty first, then filled, so the result is announced (B14). */}
                <div className={quizOutcome !== null ? styles.quizDone : undefined}>
                  <p role="status" data-testid="quiz-done" className={styles.quizDoneText}>
                    {quizOutcome !== null && (
                      <>
                        {quizOutcome.xpGained > 0 && <span className={styles.xp}>{`+${quizOutcome.xpGained}`}</span>}
                        <strong>Quiz passed.</strong>
                      </>
                    )}
                  </p>
                  {quizOutcome !== null && !quizOutcome.levelCompleted && (
                    <Button variant="secondary" as="a" href="#/levels">
                      Back to your quest
                    </Button>
                  )}
                </div>
              </>
            )}

            <p role="status" className={styles.pending}>
              {pending ? 'Level complete. Continue to see what you unlocked.' : ''}
            </p>

            {note && !canContinue && (
              <p id={noteId} className={styles.note}>
                {note}
              </p>
            )}
          </section>
        )}
      </div>

      {!allDone && (
        <div className={styles.bottom}>
          <div className={styles.bottomIn}>
            <Button variant="secondary" disabled={stepIndex === 0} onClick={() => setStepIndex((i) => Math.max(0, i - 1))}>
              Back
            </Button>
            <Button
              variant="primary"
              disabled={!canContinue}
              describedBy={canContinue ? undefined : noteId}
              onClick={onContinue}
            >
              Continue
            </Button>
          </div>
        </div>
      )}

      {next && (
        <UnlockDialog
          open={finished !== null}
          level={{ n: next.n, name: next.title }}
          finished={{ name: level.title }}
          xp={levelXp}
          badge={finished?.badge ?? undefined}
          onStart={() => navigate(`/levels/${next.id}`)}
          onClose={() => navigate('/levels')}
        />
      )}
    </div>
  )
}
