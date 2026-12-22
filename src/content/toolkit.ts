import { z } from 'zod';
import { foldQuotes } from '../coach/normalize';
import type { Reference } from './schema';
import { loadReferences } from './load';
import { checkSource, checkUnique, parseWith, required, text } from './zoneShared';

// ---------- Toolkit ----------

export const GlossaryTermSchema = z.object({ term: text, definition: text, sourceId: text.optional() }).strict();
export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>;

export const GlossaryFileSchema = z
  .object({ terms: z.array(GlossaryTermSchema).min(1) })
  .strict()
  .superRefine((g, ctx) => {
    const seen = new Set<string>();
    g.terms.forEach((t, i) => {
      const k = t.term.trim().toLowerCase();
      if (seen.has(k)) {
        ctx.addIssue({ code: 'custom', path: ['terms', i, 'term'], message: `is a duplicate term "${t.term}"` });
      }
      seen.add(k);
    });
  });

/**
 * The glossary terms whose term or definition contains the query, case-insensitively and whatever the
 * quote style (typing "don't" finds “don’t”). A blank query shows every term.
 */
export function searchGlossary(terms: GlossaryTerm[], query: string): GlossaryTerm[] {
  const fold = (s: string) => foldQuotes(s).toLowerCase();
  const needle = fold(query.trim());
  if (needle === '') return terms;
  return terms.filter((t) => fold(t.term).includes(needle) || fold(t.definition).includes(needle));
}

export const InterviewQASchema = z
  .object({ id: text, question: text, answer: z.array(text).min(1), sourceId: text.optional() })
  .strict();
export type InterviewQA = z.infer<typeof InterviewQASchema>;

export const InterviewFileSchema = z
  .object({ questions: z.array(InterviewQASchema).min(1) })
  .strict()
  .superRefine((f, ctx) => checkUnique(f.questions, (q) => q.id, 'questions', 'question id', ctx));

export const TemplateSchema = z.object({ id: text, title: text, body: text, note: text }).strict();
export type Template = z.infer<typeof TemplateSchema>;

export const TemplatesFileSchema = z
  .object({ templates: z.array(TemplateSchema).min(1) })
  .strict()
  .superRefine((f, ctx) => checkUnique(f.templates, (t) => t.id, 'templates', 'template id', ctx));

export function parseGlossary(data: unknown, refs: Reference[], key = 'content/glossary.json'): GlossaryTerm[] {
  const known = new Set(refs.map((r) => r.id));
  const { terms } = parseWith(GlossaryFileSchema, data, key);
  terms.forEach((t, i) => checkSource(t.sourceId, `terms[${i}].sourceId`, known, key));
  return terms;
}

export function parseInterview(data: unknown, refs: Reference[], key = 'content/interview.json'): InterviewQA[] {
  const known = new Set(refs.map((r) => r.id));
  const { questions } = parseWith(InterviewFileSchema, data, key);
  questions.forEach((q, i) => checkSource(q.sourceId, `questions[${i}].sourceId`, known, key));
  return questions;
}

export function parseTemplates(data: unknown, key = 'content/templates.json'): Template[] {
  return parseWith(TemplatesFileSchema, data, key).templates;
}

const glossaryFiles = import.meta.glob('/content/glossary.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const interviewFiles = import.meta.glob('/content/interview.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const templateFiles = import.meta.glob('/content/templates.json', { eager: true, import: 'default' }) as Record<string, unknown>;

let glossaryCache: GlossaryTerm[] | undefined;
let interviewCache: InterviewQA[] | undefined;
let templatesCache: Template[] | undefined;

export function loadGlossary(): GlossaryTerm[] {
  glossaryCache ??= parseGlossary(required(glossaryFiles, 'glossary.json'), loadReferences());
  return glossaryCache;
}

export function loadInterview(): InterviewQA[] {
  interviewCache ??= parseInterview(required(interviewFiles, 'interview.json'), loadReferences());
  return interviewCache;
}

export function loadTemplates(): Template[] {
  templatesCache ??= parseTemplates(required(templateFiles, 'templates.json'));
  return templatesCache;
}
