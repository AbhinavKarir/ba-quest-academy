import { useEffect, useId, useState } from 'react'
import type { Finding } from '../../coach/types'
import type { Reference } from '../../content/schema'
import { CoachPanel } from '../practice/CoachPanel'
import { COACH_PAUSE_MS } from '../practice/pause'
import type { CaseDraft, Evaluation } from './evaluate'
import styles from './Cases.module.css'

type Props = {
  index: number
  draft: CaseDraft
  onDraft: (draft: CaseDraft) => void
  evaluation: Evaluation
  refs: Reference[]
  /** Bumps each time "Check my stories" is pressed, so the coach shows its findings at once. */
  checkTick: number
  /** Boxes the last Check marked as needing work (B13); the page clears a box's mark when it is edited. */
  invalid?: { story: boolean; criteria: boolean }
  /** Lets the page move focus to a box after a failed Check (B12). */
  fieldRef?: (field: 'story' | 'criteria', el: HTMLTextAreaElement | null) => void
}

/**
 * One story + criteria editor with its live compact coach. It only displays: the pass is decided
 * and recorded by the page's single Check button.
 */
export function StoryEditor({ index, draft, onDraft, evaluation, refs, checkTick, invalid, fieldRef }: Props) {
  const uid = useId()
  const { live, blocking, blank } = evaluation
  const key = `${draft.story.trim()}\u0000${draft.criteria.trim()}`
  const [shown, setShown] = useState<{ key: string; findings: Finding[] } | null>(null)

  // After a pause in typing, show the findings. Display only.
  useEffect(() => {
    if (blank) return
    const t = setTimeout(() => setShown({ key, findings: live }), COACH_PAUSE_MS)
    return () => clearTimeout(t)
  }, [key, live, blank])

  // A Check shows the current findings at once (blank text then says what is missing).
  // Adjusting state while rendering, keyed on the tick, avoids an extra effect pass.
  const [seenTick, setSeenTick] = useState(checkTick)
  if (seenTick !== checkTick) {
    setSeenTick(checkTick)
    setShown({ key, findings: live })
  }

  const display = blank && shown?.key !== key ? null : shown
  const headId = `${uid}-h`
  const storyLabel = `${uid}-sl`
  const critLabel = `${uid}-cl`
  const summaryId = `${uid}-coach`

  return (
    <section aria-labelledby={headId} className={styles.editor}>
      <h3 id={headId} className={styles.editorTitle}>
        {`Story ${index}`}
      </h3>
      <div className={styles.input}>
        <label id={storyLabel} htmlFor={`${uid}-story`} className={styles.inputLabel}>
          Your story
        </label>
        <textarea
          id={`${uid}-story`}
          ref={(el) => fieldRef?.('story', el)}
          name={`story-${index}`}
          autoComplete="off"
          aria-labelledby={`${headId} ${storyLabel}`}
          aria-describedby={summaryId}
          aria-invalid={invalid?.story || undefined}
          className={styles.field}
          rows={3}
          value={draft.story}
          onChange={(e) => onDraft({ ...draft, story: e.target.value })}
        />
      </div>
      <div className={styles.input}>
        <label id={critLabel} htmlFor={`${uid}-crit`} className={styles.inputLabel}>
          Acceptance criteria
        </label>
        <textarea
          id={`${uid}-crit`}
          ref={(el) => fieldRef?.('criteria', el)}
          name={`criteria-${index}`}
          autoComplete="off"
          aria-labelledby={`${headId} ${critLabel}`}
          aria-describedby={summaryId}
          aria-invalid={invalid?.criteria || undefined}
          className={`${styles.field} ${styles.crit}`}
          rows={4}
          value={draft.criteria}
          onChange={(e) => onDraft({ ...draft, criteria: e.target.value })}
        />
      </div>
      <CoachPanel
        findings={display?.findings ?? []}
        refs={refs}
        checked={display !== null}
        compact
        firmLabel="Fix this to continue"
        mustClear={blocking}
        summaryId={summaryId}
        headingLevel={4}
        plain
        className={styles.coach}
      />
    </section>
  )
}
