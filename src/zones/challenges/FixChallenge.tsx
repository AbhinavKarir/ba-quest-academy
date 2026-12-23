import { useCallback, useMemo, useState } from 'react'
import { loadReferences } from '../../content/load'
import type { FixChallenge as FixChallengeData } from '../../content/challenges'
import { loadDraft, useDraftAutosave } from '../../progress/drafts'
import type { Outcome } from '../../progress/game'
import { Panel } from '../../ui'
import { usePageTitle } from '../../layout/usePageTitle'
import { TaskStep, type Draft } from '../levels/TaskStep'
import { ChallengeLinks } from './ChallengeLinks'
import { useChallengePass } from './useChallengePass'
import styles from './Challenges.module.css'

const PASS_COPY = { passed: 'Challenge passed.', done: 'Done earlier.', stillDone: 'Challenge done.' }

/**
 * Fix the story: rewrite a broken story until the coach passes it. The task step is the lessons'
 * (live coach, explicit "Check my story"); a pass is recorded only on that button, +15 once.
 * The explanation shows after any passing Check, including on a challenge done earlier.
 */
export function FixChallenge({ challenge }: { challenge: FixChallengeData }) {
  usePageTitle(challenge.title)
  const refs = useMemo(() => loadReferences(), [])
  const { pass, badge, done } = useChallengePass()
  // the rewrite comes back on the next visit, and a pass clears it.
  const draftKey = `fix:${challenge.id}`
  const starter = useMemo<Draft>(() => ({ story: challenge.starter, criteria: '' }), [challenge.starter])
  const [draft, setDraft] = useState<Draft>(() => loadDraft(draftKey) ?? starter)
  const { clear: clearDraft } = useDraftAutosave({ [draftKey]: draft }, { [draftKey]: starter })
  const [explained, setExplained] = useState(false)

  const task = useMemo(
    () => ({
      id: challenge.id,
      kind: 'story' as const,
      prompt: challenge.prompt,
      starter: challenge.starter,
      mustClear: challenge.mustClear,
      expect: challenge.expect,
    }),
    [challenge],
  )
  const onPass = useCallback(
    (id: string): Outcome => {
      clearDraft([draftKey])
      const outcome = pass(id)
      setExplained(true)
      return outcome
    },
    [pass, clearDraft, draftKey],
  )

  return (
    <div className={styles.page}>
      <p className={styles.label}>
        Fix the story <span className={styles.sample}>Fictional sample scenario.</span>
      </p>
      <h1 tabIndex={-1} className={styles.title}>{challenge.title}</h1>
      <p className={styles.instruction}>Rewrite the story until the coach passes it.</p>
      <TaskStep
        task={task}
        draft={draft}
        onDraft={setDraft}
        done={done.includes(challenge.id)}
        onPass={onPass}
        refs={refs}
        passCopy={PASS_COPY}
        headingLevel={2}
      />
      <div role="status" className={styles.badgeSlot}>
        {badge && (
          <p className={styles.badge}>
            <strong>{`Badge earned: ${badge.name}`}</strong> {badge.reason}
          </p>
        )}
      </div>
      <div aria-live="polite">
        {explained && (
          <Panel as="section" className={styles.explainBox}>
            <h2 className={styles.h2}>Why it works</h2>
            <p className={styles.explain}>{challenge.explain}</p>
          </Panel>
        )}
      </div>
      <ChallengeLinks kind="fix" id={challenge.id} />
    </div>
  )
}
