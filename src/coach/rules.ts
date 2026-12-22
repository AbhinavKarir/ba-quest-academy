import { loadRules } from '../content/load';
import type { RuleDef } from '../content/schema';

// The rule type is inferred from the content schema; re-exported for coach code.
export type { RuleDef } from '../content/schema';

export const RULES: RuleDef[] = loadRules();

const BY_ID = new Map(RULES.map((r) => [r.id, r]));

export function getRule(id: string): RuleDef {
  const rule = BY_ID.get(id);
  if (!rule) throw new Error(`Unknown coach rule: ${id}`);
  return rule;
}
