import { describe, it, expect } from 'vitest';
import { loadLevels, loadExpert, validateBadges, type Expert, type Level } from './levels';
import { checkStory } from '../coach/checkStory';
import { checkCriteria } from '../coach/checkCriteria';
import { passes } from '../coach/summary';
import { loadReferences } from './load';
import { BANKS_AND_REGULATORS, findRealName } from '../test/realNames';

// Every level file, raw, so the copy checks see exactly what is on disk.
const files = import.meta.glob('/content/levels/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

const levels: Level[] = loadLevels();
const OPTS = { template: 'connextra-with-ends' } as const;

/** Every string value in a JSON tree, with a path for the failure message. */
function strings(node: unknown, path = ''): { path: string; value: string }[] {
  if (typeof node === 'string') return [{ path, value: node }];
  if (Array.isArray(node)) return node.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  }
  return [];
}

const EM_DASH = '\u2014';
const EMOJI = /\p{Extended_Pictographic}/u;
const MARKS = /\b(IIBA|BABOK|CBAP|CCBA|ECBA)\b/i;

/**
 * Starters should trigger the level's own lesson rule (the bad example's
 * expectRule). A task that cannot must be listed here, keyed by
 * `${level id}/${task id}`, with the reason.
 */
const STARTER_EXEMPT: Record<string, string> = {
  // Level 5 teaches criteria. Its lesson rule (ac-one-outcome) is a criteria rule,
  // and starters are story text only, so these starters fail on the story instead.
  'confirmation/alert-sent': 'Level 5 lesson rule is a criteria rule; starters are story-only',
  'confirmation/confirm-it-was-me': 'Level 5 lesson rule is a criteria rule; starters are story-only',
  'confirmation/report-fraud': 'Level 5 lesson rule is a criteria rule; starters are story-only',
};

/** True when the correct option is strictly longer than every other option. */
function answerIsLongest(q: Level['quiz'][number]): boolean {
  const len = (id: string) => q.options.find((o) => o.id === id)?.text.length ?? 0;
  const mine = len(q.answer);
  return q.options.every((o) => o.id === q.answer || o.text.length < mine);
}

/**
 * the rule ids each task must clear, and one hand-written answer per gated task
 * (kept here, not in content) that proves the gate can be passed.
 */
const MUST_CLEAR: Record<string, string[]> = {
  'clean-stories/clean-payment-story': ['atomic', 'minimal', 'problem-oriented', 'unambiguous'],
  'invest-gate/write-account-story': ['too-big'],
  'too-big-to-ship/write-preapproval-slice': ['too-big'],
};
const PASSING_ANSWER: Record<string, string> = {
  'clean-stories/clean-payment-story':
    'As a customer, I want to send money to a friend using their email address, so that I can pay them back for concert tickets.',
  'invest-gate/write-account-story':
    'As a college student, I want to open a chequing account online, so that I can get paid by my part-time job.',
  'too-big-to-ship/write-preapproval-slice':
    'As a self-employed home buyer, I want to see how much I could borrow based on my last two years of income, so that I know my budget before I bid on a condo.',
};

describe('task gates (mustClear)', () => {
  const tasks = levels.flatMap((l) => l.tasks.map((t) => ({ key: `${l.id}/${t.id}`, level: l, task: t })));

  it('only the Level 3, 4 and 6 tasks are gated, with the expected rule ids', () => {
    const gated = Object.fromEntries(tasks.filter(({ task }) => task.mustClear).map(({ key, task }) => [key, task.mustClear]));
    expect(gated).toEqual(MUST_CLEAR);
  });

  describe.each(Object.entries(MUST_CLEAR))('%s', (key, ids) => {
    const { level, task } = tasks.find((t) => t.key === key)!;
    const hits = (story: string) => checkStory(story, OPTS).filter((f) => ids.includes(f.ruleId)).map((f) => f.ruleId);

    it("the level's good example has none of the gated findings", () => {
      expect(hits(level.examples.good.story)).toEqual([]);
    });

    it('the starter has at least one gated finding', () => {
      expect(hits(task.starter ?? '').length).toBeGreaterThan(0);
    });

    it('a hand-written answer passes the gate', () => {
      const findings = checkStory(PASSING_ANSWER[key], OPTS);
      expect(passes(findings, ids), findings.map((f) => f.ruleId).join(', ')).toBe(true);
    });
  });
});

describe('level content', () => {
  it('loads Levels 1-7 with the spec ids, in order', () => {
    expect(levels.map((l) => [l.n, l.id])).toEqual([
      [1, 'the-card'],
      [2, 'the-why'],
      [3, 'clean-stories'],
      [4, 'invest-gate'],
      [5, 'confirmation'],
      [6, 'too-big-to-ship'],
      [7, 'regulated-sprint'],
    ]);
    expect(levels).toHaveLength(Object.keys(files).length);
  });

  it('Level 5 has exactly 3 tasks, all story+criteria; every other level has 1', () => {
    for (const level of levels) {
      if (level.n === 5) {
        expect(level.tasks.map((t) => t.kind)).toEqual(['story+criteria', 'story+criteria', 'story+criteria']);
      } else {
        expect(level.tasks, level.id).toHaveLength(1);
      }
    }
  });

  it("Level 7's task is story+criteria", () => {
    expect(levels[6].tasks.map((t) => t.kind)).toEqual(['story+criteria']);
  });

  it('Level 5 examples carry criteria, and the bad one fails on a criteria rule, not the story', () => {
    const { good, bad } = levels[4].examples;
    expect(good.criteria).toBeDefined();
    expect(bad.criteria).toBeDefined();
    expect(passes(checkStory(bad.story, OPTS))).toBe(true);
    expect(checkCriteria(bad.criteria ?? '').map((f) => f.ruleId)).toContain(bad.expectRule);
  });

  it('STARTER_EXEMPT lists only real level/task ids', () => {
    const real = levels.flatMap((l) => l.tasks.map((t) => `${l.id}/${t.id}`));
    for (const key of Object.keys(STARTER_EXEMPT)) expect(real, key).toContain(key);
  });

  describe.each(levels.map((l) => [l.id, l] as const))('%s', (_id, level) => {
    it('good example gets no coach findings at all, not even hints', () => {
      const { story, criteria } = level.examples.good;
      expect(checkStory(story, OPTS), story).toEqual([]);
      if (criteria !== undefined) expect(checkCriteria(criteria)).toEqual([]);
    });

    it('bad example triggers its expectRule', () => {
      const { story, criteria, expectRule } = level.examples.bad;
      const findings = [...checkStory(story, OPTS), ...(criteria !== undefined ? checkCriteria(criteria) : [])];
      expect(findings.map((f) => f.ruleId)).toContain(expectRule);
    });

    it('every starter fails the coach, so there is something to fix', () => {
      for (const task of level.tasks) {
        if (task.starter !== undefined) expect(passes(checkStory(task.starter, OPTS)), task.id).toBe(false);
      }
    });

    it("every starter triggers the level's lesson rule (or is exempt with a reason)", () => {
      const rule = level.examples.bad.expectRule;
      for (const task of level.tasks) {
        if (task.starter === undefined || STARTER_EXEMPT[`${level.id}/${task.id}`]) continue;
        const ids = checkStory(task.starter, OPTS).map((f) => f.ruleId);
        expect(ids, `${task.id} should trigger ${rule}`).toContain(rule);
      }
    });

    it('every lessonSources id exists and does not repeat the research card source', () => {
      const known = new Set(loadReferences().map((r) => r.id));
      for (const id of level.lessonSources ?? []) {
        expect(known.has(id), id).toBe(true);
        expect(id, 'already the research card source').not.toBe(level.research.sourceId);
      }
      expect(new Set(level.lessonSources ?? []).size).toBe((level.lessonSources ?? []).length);
    });

    it('every quiz question has three options', () => {
      for (const q of level.quiz) expect(q.options, q.id).toHaveLength(3);
    });
  });

  it('the correct option is the longest in at most a third of quiz questions', () => {
    const questions = levels.flatMap((l) => l.quiz.map((q) => ({ key: `${l.id}/${q.id}`, q })));
    const longest = questions.filter(({ q }) => answerIsLongest(q)).map(({ key }) => key);
    expect(longest.length, `answer is longest in: ${longest.join(', ')}`).toBeLessThanOrEqual(
      Math.floor(questions.length / 3),
    );
  });

  it('no answer position (index in the authored options) holds more than 40% of answers', () => {
    const questions = levels.flatMap((l) => l.quiz);
    const counts = new Map<number, number>();
    for (const q of questions) {
      const i = q.options.findIndex((o) => o.id === q.answer);
      counts.set(i, (counts.get(i) ?? 0) + 1);
    }
    for (const [i, n] of counts) {
      expect(n / questions.length, `position ${i} holds ${n} of ${questions.length}`).toBeLessThanOrEqual(0.4);
    }
  });

  it('no level can be passed by choosing the same authored position every time', () => {
    for (const level of levels) {
      const positions = level.quiz.map((q) => q.options.findIndex((o) => o.id === q.answer));
      expect(new Set(positions).size, `${level.id}: ${positions.join(', ')}`).toBe(3);
    }
  });

  describe.each(Object.entries(files))('%s copy', (_key, data) => {
    it('has no em dash, emoji, certification marks or real bank names', () => {
      for (const { path, value } of strings(data)) {
        expect(value.includes(EM_DASH), `${path}: em dash`).toBe(false);
        expect(EMOJI.test(value), `${path}: emoji`).toBe(false);
        expect(MARKS.test(value), `${path}: certification mark`).toBe(false);
        expect(findRealName(value, BANKS_AND_REGULATORS), `${path}: real name`).toBeNull();
      }
    });
  });
});

const expertFiles = import.meta.glob('/content/expert.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

/** Option labels for the quiz-only topics an expert answer can name. */
const TOPIC_LABELS: Record<string, RegExp> = {
  'conflict-free': /^Conflicts with another story/,
  independent: /^Not independent/,
  complete: /^Incomplete/,
  'conceptually sound': /^Not conceptually sound/,
};
const NO_DEFECT = /^No defect$/;

describe('expert content', () => {
  // Loaded inside each test, so a missing or broken file fails tests, not collection.
  const load = () => loadExpert();
  const answerText = (item: Expert['items'][number]) =>
    item.options.find((o) => o.id === item.answer)?.text ?? '';

  it('loads with 6-8 items, each with 3-4 options', () => {
    const expert = load();
    expect(expert.items.length).toBeGreaterThanOrEqual(6);
    expect(expert.items.length).toBeLessThanOrEqual(8);
    for (const item of expert.items) {
      expect(item.options.length, item.id).toBeGreaterThanOrEqual(3);
      expect(item.options.length, item.id).toBeLessThanOrEqual(4);
    }
  });

  it('has at least one item whose answer is "No defect"', () => {
    const expert = load();
    expect(expert.items.some((item) => NO_DEFECT.test(answerText(item)))).toBe(true);
  });

  it.each(Object.entries(TOPIC_LABELS))('has at least one item whose answer is %s', (_topic, label) => {
    const expert = load();
    expect(expert.items.some((item) => label.test(answerText(item)))).toBe(true);
  });

  it('every answer names a known topic or "No defect"', () => {
    const expert = load();
    const known = [...Object.values(TOPIC_LABELS), NO_DEFECT];
    for (const item of expert.items) {
      expect(known.some((re) => re.test(answerText(item))), item.id).toBe(true);
    }
  });

  it('every story passes the coach (expert defects are set-level, not structural)', () => {
    const expert = load();
    const stories = expert.items.map((i) => i.story);
    for (const item of expert.items) {
      const backlog = stories.filter((s) => s !== item.story);
      const findings = checkStory(item.story, { ...OPTS, backlog });
      expect(passes(findings), `${item.id}: ${findings.map((f) => f.ruleId).join(', ')}`).toBe(true);
    }
  });

  it('badge ids are unique across all levels and expert mode', () => {
    const expert = load();
    expect(expert.badge.id).toBe('badge-expert');
    expect(() => validateBadges(levels, expert)).not.toThrow();
  });

  it('level badges use the badge-<level id> pattern', () => {
    for (const level of levels) expect(level.badge.id).toBe(`badge-${level.id}`);
  });

  it('content/expert.json exists', () => {
    expect(Object.keys(expertFiles)).toEqual(['/content/expert.json']);
  });

  describe.each(Object.entries(expertFiles))('%s copy', (_key, data) => {
    it('has no em dash, emoji, certification marks or real bank names', () => {
      for (const { path, value } of strings(data)) {
        expect(value.includes(EM_DASH), `${path}: em dash`).toBe(false);
        expect(EMOJI.test(value), `${path}: emoji`).toBe(false);
        expect(MARKS.test(value), `${path}: certification mark`).toBe(false);
        expect(findRealName(value, BANKS_AND_REGULATORS), `${path}: real name`).toBeNull();
      }
    });
  });
});
