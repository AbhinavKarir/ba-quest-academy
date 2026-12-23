import { getRule } from './rules';
import type { Finding } from './types';

/**
 * Builds a Finding from a rule in content/rules.json. `{word}` is filled when given, in the message
 * and in the fix (the short line a compact card shows), so the card can name the gap. `{hint}` is a
 * second blank, for the words to try.
 */
export function finding(ruleId: string, word?: string, hint = ''): Finding {
  const r = getRule(ruleId);
  const fill = (s: string) => (word === undefined ? s : s.replace('{word}', () => word).replace('{hint}', () => hint));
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
