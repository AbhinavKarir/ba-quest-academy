import { CoachCard, Panel } from '../../ui';
import { summarize } from '../../coach/summary';
import { coachSummary } from './coachSummary';
import type { Finding } from '../../coach/types';
import type { Reference } from '../../content/schema';
import styles from './StoryLab.module.css';

/**
 * The coach's summary line, finding cards and scope note. Shared by the Story Lab (full cards, h2)
 * and the lesson player's task steps (compact cards, h3 under the step's h2).
 *
 * The summary is not a live region (B8): each page announces a Check once, through its own status
 * line or by moving focus to a field that `summaryId` describes.
 */
export function CoachPanel({
  findings,
  refs,
  checked,
  compact = false,
  headingLevel = 2,
  plain = false,
  firmLabel,
  message,
  mustClear = [],
  summaryId,
  tip,
  className,
}: {
  findings: Finding[];
  refs: Reference[];
  checked: boolean;
  compact?: boolean;
  headingLevel?: 2 | 3 | 4;
  /** A bare section instead of a raised panel (where it would sit inside another panel-like block). */
  plain?: boolean;
  /** Passed to each CoachCard. */
  firmLabel?: string;
  /** Shown in place of the summary, with no cards (a done task not yet edited). */
  message?: string;
  /** Rule ids that block here even as hints (a lesson task's gate): counted and labelled as "to fix". */
  mustClear?: readonly string[];
  /** id for the summary line, so the story and criteria boxes can point at it (aria-describedby). */
  summaryId?: string;
  /** A next step, shown only when there is nothing to fix or look at. */
  tip?: string;
  className?: string;
}) {
  const { firm, likely, hints: allHints } = summarize(findings);
  const gated = allHints.filter((f) => mustClear.includes(f.ruleId));
  const hints = allHints.filter((f) => !mustClear.includes(f.ruleId));
  const ordered = message ? [] : [...firm, ...likely, ...gated, ...hints];
  const summary = coachSummary(findings, { checked, mustClear, message });
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  const body = (
    <>
      <Heading
        id={summaryId}
        className={styles.coachHeading}
        data-testid="coach-summary"
      >
        {summary}
      </Heading>
      <div className={styles.cards} data-testid="findings">
        {ordered.map((f, i) => (
          <CoachCard
            key={`${f.ruleId}-${i}`}
            finding={f}
            reference={refs.find((r) => r.id === f.sourceId)}
            compact={compact}
            more={compact}
            firmLabel={firmLabel}
            blocking={f.severity === 'hint' && mustClear.includes(f.ruleId)}
          />
        ))}
      </div>
      {tip && checked && !message && findings.length === 0 && (
        <p className={styles.tip}>
          <strong>Next step</strong> {tip}
        </p>
      )}
      <p className={styles.note}>The coach checks structure, not business value.</p>
    </>
  );
  if (plain) return <section className={className}>{body}</section>;
  return (
    <Panel as="section" className={className ? `${styles.coach} ${className}` : styles.coach}>
      {body}
    </Panel>
  );
}
