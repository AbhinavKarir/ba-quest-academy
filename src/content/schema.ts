import { z } from 'zod';
// types.ts has no imports, so this cannot form a cycle.
import { SEVERITIES } from '../coach/types';

const text = z.string().min(1);

/** One coach rule in content/rules.json. `RuleDef` is inferred from this schema. */
export const RuleDefSchema = z.object({
  id: text,
  severity: z.enum(SEVERITIES),
  criterion: text,
  message: text,
  why: text,
  fix: text,
  example: text,
  sourceId: text,
  /** Word list used by wording rules. */
  words: z.array(text).optional(),
  /** atomic only: a comma followed by one of these verbs joins two actions ("rename it, set a limit"). */
  commaVerbs: z.array(text).optional(),
  /** atomic only: verbs that are often nouns ("transfer"), so they need an object or another verb beside them. */
  nounVerbs: z.array(text).optional(),
});

export type RuleDef = z.infer<typeof RuleDefSchema>;

export const ReferenceSchema = z.object({
  id: text,
  apa: text,
  url: z.string().url(),
  openAccess: z.boolean(),
  verified: z.boolean(),
});

export type Reference = z.infer<typeof ReferenceSchema>;
