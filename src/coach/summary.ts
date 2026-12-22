import type { Finding } from './types';

/**
 * A story passes when no `firm` or `likely` finding remains. A `hint` blocks only when its rule id
 * is on `mustClear` (a lesson task's own skill gate); elsewhere hints never block.
 */
export function passes(findings: Finding[], mustClear: readonly string[] = []): boolean {
  return !findings.some((f) => f.severity === 'firm' || f.severity === 'likely' || mustClear.includes(f.ruleId));
}

/** Groups findings by severity, keeping input order within each group. */
export function summarize(findings: Finding[]): {
  status: 'pass' | 'fix';
  firm: Finding[];
  likely: Finding[];
  hints: Finding[];
} {
  const firm = findings.filter((f) => f.severity === 'firm');
  const likely = findings.filter((f) => f.severity === 'likely');
  const hints = findings.filter((f) => f.severity === 'hint');
  return { status: passes(findings) ? 'pass' : 'fix', firm, likely, hints };
}
