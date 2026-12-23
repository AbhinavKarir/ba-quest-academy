import { summarize } from '../../coach/summary';
import type { Finding } from '../../coach/types';

/** The summary line's text, so a Check can announce exactly what the panel shows. */
export function coachSummary(
  findings: Finding[],
  { checked = true, mustClear = [], message }: { checked?: boolean; mustClear?: readonly string[]; message?: string } = {},
): string {
  if (message) return message;
  if (!checked) return 'Coach: waiting for your story';
  const { firm, likely, hints: allHints } = summarize(findings);
  const gated = allHints.filter((f) => mustClear.includes(f.ruleId)).length;
  const hints = allHints.length - gated;
  const toFix = firm.length + likely.length + gated;
  return toFix + hints === 0 ? 'Coach: structure passed' : `Coach: ${toFix} to fix, ${hints} worth a look`;
}
