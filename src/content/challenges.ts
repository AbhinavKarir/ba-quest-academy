import { z, type ZodType } from 'zod';
import { RULES } from '../coach/rules';
import { ExpectSchema } from './levelSchema';
import { shortKey } from './levels';
import { checkUnique, IdText, parseWith, posInt, text } from './zoneShared';

// ---------- Challenges ----------

export const FixChallengeSchema = z
  .object({
    id: text,
    kind: z.literal('fix'),
    title: text,
    prompt: text,
    starter: text,
    mustClear: z.array(text).min(1, { message: 'must list at least 1 rule id when present' }).optional(),
    /** What the rewrite has to be about. */
    expect: ExpectSchema.optional(),
    explain: text,
  })
  .strict();
export type FixChallenge = z.infer<typeof FixChallengeSchema>;

export const SpotChallengeSchema = z
  .object({
    id: text,
    kind: z.literal('spot'),
    title: text,
    story: text,
    criteria: text.optional(),
    options: z.array(IdText).min(3).max(4),
    answer: text,
    explain: text,
  })
  .strict()
  .superRefine((c, ctx) => {
    checkUnique(c.options, (o) => o.id, 'options', 'option id', ctx);
    if (!c.options.some((o) => o.id === c.answer)) {
      ctx.addIssue({ code: 'custom', path: ['answer'], message: `"${c.answer}" is not one of the option ids` });
    }
  });
export type SpotChallenge = z.infer<typeof SpotChallengeSchema>;

export const SplitChallengeSchema = z
  .object({
    id: text,
    kind: z.literal('split'),
    title: text,
    epic: text,
    cards: z.array(IdText).min(4).max(8),
    slices: z.array(z.object({ id: text, label: text }).strict()).min(2).max(4),
    answer: z.record(z.string(), z.array(text).min(1, { message: 'must place at least 1 card in each slice' })),
    explain: text,
  })
  .strict()
  .superRefine((c, ctx) => {
    checkUnique(c.cards, (x) => x.id, 'cards', 'card id', ctx);
    checkUnique(c.slices, (x) => x.id, 'slices', 'slice id', ctx);
    const sliceIds = new Set(c.slices.map((s) => s.id));
    const cardIds = new Set(c.cards.map((x) => x.id));
    for (const key of Object.keys(c.answer)) {
      if (!sliceIds.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['answer', key], message: `"${key}" is not a slice id` });
      }
    }
    for (const id of sliceIds) {
      if (!(id in c.answer)) {
        ctx.addIssue({ code: 'custom', path: ['answer'], message: `is missing slice "${id}"` });
      }
    }
    const placed = new Map<string, number>();
    for (const [key, ids] of Object.entries(c.answer)) {
      ids.forEach((id, i) => {
        if (!cardIds.has(id)) {
          ctx.addIssue({ code: 'custom', path: ['answer', key, i], message: `"${id}" is not a card id` });
        }
        placed.set(id, (placed.get(id) ?? 0) + 1);
      });
    }
    for (const id of cardIds) {
      const n = placed.get(id) ?? 0;
      if (n === 0) {
        ctx.addIssue({ code: 'custom', path: ['answer'], message: `does not place card "${id}"` });
      } else if (n > 1) {
        ctx.addIssue({ code: 'custom', path: ['answer'], message: `places card "${id}" ${n} times` });
      }
    }
  });
export type SplitChallenge = z.infer<typeof SplitChallengeSchema>;

export const PrioritiseChallengeSchema = z
  .object({
    id: text,
    kind: z.literal('prioritise'),
    title: text,
    brief: text,
    capacity: posInt,
    items: z
      .array(z.object({ id: text, text, points: posInt, mustReason: text.optional() }).strict())
      .min(5)
      .max(8),
    requiredMust: z.array(text).min(1, { message: 'must list at least 1 item id' }),
    explain: text,
  })
  .strict()
  .superRefine((c, ctx) => {
    checkUnique(c.items, (x) => x.id, 'items', 'item id', ctx);
    const byId = new Map(c.items.map((x) => [x.id, x.points]));
    let total = 0;
    const seen = new Set<string>();
    c.requiredMust.forEach((id, i) => {
      const points = byId.get(id);
      if (points === undefined) {
        ctx.addIssue({ code: 'custom', path: ['requiredMust', i], message: `"${id}" is not one of the item ids` });
        return;
      }
      if (seen.has(id)) {
        ctx.addIssue({ code: 'custom', path: ['requiredMust', i], message: `repeats "${id}"` });
        return;
      }
      seen.add(id);
      total += points;
    });
    if (total > c.capacity) {
      ctx.addIssue({
        code: 'custom',
        path: ['requiredMust'],
        message: `needs ${total} points but capacity is ${c.capacity}`,
      });
    }
  });
export type PrioritiseChallenge = z.infer<typeof PrioritiseChallengeSchema>;

export type Challenge = FixChallenge | SpotChallenge | SplitChallenge | PrioritiseChallenge;
export type ChallengeKind = Challenge['kind'];

export const CHALLENGE_KINDS = ['fix', 'spot', 'split', 'prioritise'] as const;

export const ChallengeFileSchemas = {
  fix: z.object({ items: z.array(FixChallengeSchema) }).strict(),
  spot: z.object({ items: z.array(SpotChallengeSchema) }).strict(),
  split: z.object({ items: z.array(SplitChallengeSchema) }).strict(),
  prioritise: z.object({ items: z.array(PrioritiseChallengeSchema) }).strict(),
} as const;

export function parseChallenges(files: Record<string, unknown>): Challenge[] {
  const ruleIds = new Set(RULES.map((r) => r.id));
  const byKind = new Map<ChallengeKind, { key: string; items: Challenge[] }>();

  for (const rawKey of Object.keys(files).sort()) {
    const key = shortKey(rawKey);
    const name = key.replace(/^.*\//, '').replace(/\.json$/, '');
    const kind = CHALLENGE_KINDS.find((k) => k === name);
    if (!kind) {
      throw new Error(`${key}: file name must be one of ${CHALLENGE_KINDS.join(', ')}`);
    }
    const schema: ZodType<{ items: Challenge[] }> = ChallengeFileSchemas[kind];
    const parsed = parseWith(schema, files[rawKey], key);
    const items = parsed.items;
    items.forEach((item, i) => {
      if (item.kind === 'fix') {
        item.mustClear?.forEach((id, j) => {
          if (!ruleIds.has(id)) {
            throw new Error(`${key}: items[${i}].mustClear[${j}] "${id}" is not a coach rule id`);
          }
        });
      }
    });
    byKind.set(kind, { key, items });
  }

  const ids = new Map<string, string>();
  const out: Challenge[] = [];
  for (const kind of CHALLENGE_KINDS) {
    const entry = byKind.get(kind);
    if (!entry) continue;
    for (const item of entry.items) {
      const other = ids.get(item.id);
      if (other) throw new Error(`${entry.key}: duplicate id "${item.id}" (also in ${other})`);
      ids.set(item.id, entry.key);
      out.push(item);
    }
  }
  return out;
}

const challengeFiles = import.meta.glob('/content/challenges/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

let challengesCache: Challenge[] | undefined;

export function loadChallenges(): Challenge[] {
  challengesCache ??= parseChallenges(challengeFiles);
  return challengesCache;
}
