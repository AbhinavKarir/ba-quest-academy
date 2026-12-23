import { z, type RefinementCtx } from 'zod';

const text = z.string().min(1);

export const LESSON_WORD_LIMIT = 180;
export const RESEARCH_WORD_LIMIT = 60;

/** Words are runs of non-whitespace characters, after trimming. */
export function countWords(s: string): number {
  const t = s.trim();
  return t === '' ? 0 : t.split(/\s+/).length;
}

/** One idea an answer has to touch (see coach/fit.ts). The first two words are shown to the learner. */
const IdeaSchema = z
  .object({ idea: text, words: z.array(z.string().regex(/^[a-z][a-z’ -]*\*?$/)).min(3) })
  .strict()
  .refine((i) => !i.words.slice(0, 2).some((w) => w.endsWith('*')), { message: 'must start with two plain words to show' });

export const ExpectSchema = z
  .object({ story: z.array(IdeaSchema).min(1), criteria: z.array(IdeaSchema).min(1).optional() })
  .strict();

const OptionSchema = z.object({ id: text, text }).strict();

const BadgeSchema = z.object({ id: text, name: text, reason: text }).strict();

/** Shared by quiz questions and expert items: unique option ids, answer among them. */
function checkChoice(
  value: { options: { id: string }[]; answer: string },
  ctx: RefinementCtx,
): void {
  const seen = new Set<string>();
  value.options.forEach((option, i) => {
    if (seen.has(option.id)) {
      ctx.addIssue({
        code: 'custom',
        path: ['options', i, 'id'],
        message: `is a duplicate option id "${option.id}"`,
      });
    }
    seen.add(option.id);
  });
  if (!seen.has(value.answer)) {
    ctx.addIssue({
      code: 'custom',
      path: ['answer'],
      message: `"${value.answer}" is not one of the option ids`,
    });
  }
}

const options = z.array(OptionSchema).min(2);

export const QuizQuestionSchema = z
  .object({ id: text, prompt: text, options, answer: text, explain: text })
  .strict()
  .superRefine(checkChoice);

export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const LevelTaskSchema = z.object({
  id: text,
  prompt: text,
  kind: z.enum(['story', 'story+criteria']),
  starter: text.optional(),
  /** Coach rule ids this task must clear, even hints. Checked against RULES by parseLevels. */
  mustClear: z.array(text).min(1, { message: 'must list at least 1 rule id when present' }).optional(),
  /** What the answer has to be about, so a well-shaped but unrelated story does not pass. */
  expect: ExpectSchema.optional(),
}).strict();

export type LevelTask = z.infer<typeof LevelTaskSchema>;

const GoodExampleSchema = z.object({ story: text, criteria: text.optional(), why: text }).strict();
const BadExampleSchema = GoodExampleSchema.extend({ expectRule: text }).strict();

export const LevelSchema = z
  .object({
    id: text,
    n: z.number().int().min(1),
    title: text,
    skill: text,
    scenario: text,
    jobAnchor: text,
    lesson: z
      .array(text)
      .min(1)
      .superRefine((paragraphs, ctx) => {
        const total = paragraphs.reduce((sum, p) => sum + countWords(p), 0);
        if (total > LESSON_WORD_LIMIT) {
          ctx.addIssue({
            code: 'custom',
            message: `has ${total} words, over the limit of ${LESSON_WORD_LIMIT}`,
          });
        }
      }),
    /** Reference ids for lesson claims the research card does not cover. */
    lessonSources: z.array(text).min(1, { message: 'must list at least 1 source when present' }).optional(),
    examples: z.object({ good: GoodExampleSchema, bad: BadExampleSchema }).strict(),
    research: z.object({
      text: text.refine((t) => countWords(t) <= RESEARCH_WORD_LIMIT, {
        message: `has more than ${RESEARCH_WORD_LIMIT} words`,
      }),
      sourceId: text,
    }).strict(),
    tasks: z.array(LevelTaskSchema).min(1, { message: 'must have at least 1 task' }),
    quiz: z.array(QuizQuestionSchema).length(3, { message: 'must have exactly 3 questions' }),
    badge: BadgeSchema,
  })
  .strict()
  .superRefine((level, ctx) => {
    const taskIds = new Set<string>();
    level.tasks.forEach((task, i) => {
      if (taskIds.has(task.id)) {
        ctx.addIssue({ code: 'custom', path: ['tasks', i, 'id'], message: `is a duplicate task id "${task.id}"` });
      }
      taskIds.add(task.id);
    });
    const quizIds = new Set<string>();
    level.quiz.forEach((q, i) => {
      if (quizIds.has(q.id)) {
        ctx.addIssue({ code: 'custom', path: ['quiz', i, 'id'], message: `is a duplicate quiz question id "${q.id}"` });
      }
      quizIds.add(q.id);
    });
  });

export type Level = z.infer<typeof LevelSchema>;

export const ExpertItemSchema = z
  .object({ id: text, story: text, options, answer: text, explain: text })
  .strict()
  .superRefine(checkChoice);

export type ExpertItem = z.infer<typeof ExpertItemSchema>;

export const ExpertSchema = z
  .object({ intro: text, items: z.array(ExpertItemSchema).min(1), badge: BadgeSchema })
  .strict()
  .superRefine((expert, ctx) => {
    const ids = new Set<string>();
    expert.items.forEach((item, i) => {
      if (ids.has(item.id)) {
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `is a duplicate item id "${item.id}"` });
      }
      ids.add(item.id);
    });
  });

export type Expert = z.infer<typeof ExpertSchema>;
