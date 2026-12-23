import { z } from 'zod';
import type { Reference } from './schema';
import { loadReferences } from './load';
import { ExpectSchema } from './levelSchema';
import { shortKey } from './levels';
import { checkSource, parseWith, text } from './zoneShared';

// ---------- Case studies ----------

export const CaseStudySchema = z
  .object({
    id: text,
    title: text,
    scenario: text,
    brief: z.array(text).min(1),
    stakeholders: z.array(z.object({ name: text, role: text, quote: text }).strict()).min(2).max(4),
    task: z
      .object({
        prompt: text,
        kind: z.literal('story+criteria'),
        count: z.union([z.literal(2), z.literal(3)]),
        /** What every story in the case has to be about. */
        expect: ExpectSchema.optional(),
      })
      .strict(),
    model: z.array(z.object({ story: text, criteria: text, why: text }).strict()),
    /** Optional note shown with the model answer, e.g. a dependency between stories. */
    compareNote: text.optional(),
    sources: z.array(text).min(1, { message: 'must list at least 1 source' }),
  })
  .strict()
  .superRefine((c, ctx) => {
    if (c.model.length !== c.task.count) {
      ctx.addIssue({
        code: 'custom',
        path: ['model'],
        message: `has ${c.model.length} entries but task.count is ${c.task.count}`,
      });
    }
  });
export type CaseStudy = z.infer<typeof CaseStudySchema>;

export function parseCases(files: Record<string, unknown>, refs: Reference[]): CaseStudy[] {
  const known = new Set(refs.map((r) => r.id));
  const ids = new Map<string, string>();
  return Object.keys(files)
    .sort()
    .map((rawKey) => {
      const key = shortKey(rawKey);
      const study = parseWith(CaseStudySchema, files[rawKey], key);
      study.sources.forEach((id, i) => checkSource(id, `sources[${i}]`, known, key));
      const other = ids.get(study.id);
      if (other) throw new Error(`${key}: duplicate id "${study.id}" (also in ${other})`);
      ids.set(study.id, key);
      return study;
    });
}

const caseFiles = import.meta.glob('/content/cases/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

let casesCache: CaseStudy[] | undefined;

export function loadCases(): CaseStudy[] {
  casesCache ??= parseCases(caseFiles, loadReferences());
  return casesCache;
}
