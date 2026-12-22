import { getRule } from './rules';
import type { Finding } from './types';

/**
 * Builds a Finding from a rule in content/rules.json. `{word}` is filled when given, in the message
 * and in the fix (the short line a compact card shows), so the card can name the gap.
 */
export function finding(ruleId: string, word?: string): Finding {
  const r = getRule(ruleId);
  const fill = (s: string) => (word === undefined ? s : s.replace('{word}', () => word));
  return {
    ruleId: r.id,
    severity: r.severity,
    criterion: r.criterion,
    message: fill(r.message),
    why: r.why,
    fix: fill(r.fix),
    example: r.example,
    sourceId: r.sourceId,
  };
}
