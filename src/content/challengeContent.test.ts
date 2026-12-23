import { describe, it, expect } from 'vitest';
import {
  loadChallenges,
  type Challenge,
  type FixChallenge,
  type SpotChallenge,
  type SplitChallenge,
  type PrioritiseChallenge,
} from './challenges';
import { checkStory } from '../coach/checkStory';
import { checkCriteria } from '../coach/checkCriteria';
import { passes } from '../coach/summary';
import { getRule } from '../coach/rules';
import { BANKS_AND_REGULATORS, findRealName } from '../test/realNames';

// Every challenge file, raw, so the copy checks see exactly what is on disk.
const files = import.meta.glob('/content/challenges/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

const OPTS = { template: 'connextra-with-ends' } as const;

// Loaded inside each test, so a missing or broken file fails tests, not collection.
const load = (): Challenge[] => loadChallenges();

/** Challenges of one kind; an empty list fails the calling test, so no check passes vacuously. */
function ofKind<T extends Challenge>(kind: T['kind']): T[] {
  const list = load().filter((c): c is T => c.kind === kind);
  expect(list.length, `no ${kind} challenges loaded`).toBeGreaterThan(0);
  return list;
}
const fixes = () => ofKind<FixChallenge>('fix');
const spots = () => ofKind<SpotChallenge>('spot');
const splits = () => ofKind<SplitChallenge>('split');
const prioritises = () => ofKind<PrioritiseChallenge>('prioritise');

/** Every string value in a JSON tree, with a path for the failure message. */
function strings(node: unknown, path = ''): { path: string; value: string }[] {
  if (typeof node === 'string') return [{ path, value: node }];
  if (Array.isArray(node)) return node.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  }
  return [];
}

/** Sentences in plain copy: end punctuation followed by a space or the end. */
function sentenceCount(text: string): number {
  return text.split(/[.!?]["”]?(?:\s+|$)/).filter((s) => s.trim() !== '').length;
}

const ids = (findings: { ruleId: string }[]) => findings.map((f) => f.ruleId);

/**
 * Fix the story: the one rule each starter is broken on, and a hand-written answer (kept here,
 * not in content) that proves the challenge can be passed.
 */
const FIX_RULE: Record<string, string> = {
  'stub-reason': 'so-that',
  'two-in-one': 'atomic',
  'notes-in-story': 'minimal',
  'screen-not-need': 'problem-oriented',
  'vague-dispute': 'unambiguous',
  'whole-journey': 'too-big',
};
const PASSING_ANSWER: Record<string, string> = {
  'stub-reason':
    'As a self-employed tutor, I want to deposit a cheque by taking a photo of it, so that I do not have to leave work to visit a branch.',
  'two-in-one':
    'As a joint account holder, I want to set a monthly spending limit on our shared account, so that we stay within our household budget.',
  'notes-in-story':
    'As a chequing account holder, I want to update my mailing address in the app, so that my statements and new cards reach my new home.',
  'screen-not-need':
    'As a credit card holder, I want to tell the bank the dates I will be travelling, so that my card keeps working while I am abroad.',
  'vague-dispute':
    'As a credit card holder, I want to dispute a charge from my phone, so that I can report it during a break at work.',
  'whole-journey':
    'As a small business owner, I want to pay a supplier from my business account, so that I can stop writing cheques.',
};

/**
 * Lazy edits a learner might try that dodge the coach's old word lists.
 * Each must still fail its challenge.
 */
const LAZY_EDITS: Record<string, string[]> = {
  'two-in-one': [
    'As a joint account holder, I want to rename our shared account, then set a monthly spending limit, so that we can manage our household budget together.',
    'As a joint account holder, I want to rename our shared account, set a monthly spending limit, so that we can manage our household budget together.',
    'As a joint account holder, I want to rename our shared account as well as set a monthly spending limit, so that we can manage our household budget together.',
  ],
  'screen-not-need': [
    'As a credit card holder, I want to pick my travel dates from a calendar, so that my card keeps working while I am abroad.',
    'As a credit card holder, I want to pick my travel dates from a drop down, so that my card keeps working while I am abroad.',
    'As a credit card holder, I want to pick my travel dates from a menu, so that my card keeps working while I am abroad.',
  ],
};

/**
 * Spot the problem: every option is one of these labels, so the same defect reads the same way
 * everywhere. A label maps to the coach rule that detects it, or to null for quiz-only topics
 * (the coach cannot see them) and "No defect".
 */
const SPOT_LABELS: Record<string, string | null> = {
  'Missing the reason the person wants it': 'so-that',
  'Says “so I can” instead of “so that”': 'so-that-wording',
  'Two features in one story': 'atomic',
  'Describes the screen, not the need': 'problem-oriented',
  'Uses a vague word nobody can test': 'unambiguous',
  'Too big to estimate or finish in one go': 'too-big',
  'Not written as a user story': 'uniform',
  'One criterion checks two results': 'ac-one-outcome',
  'A criterion skips the When step': 'ac-structure',
  'Criteria contradict the story': null,
  'Criteria miss a key result': null,
  'Not valuable on its own': null,
  'No defect': null,
};
const NO_DEFECT = 'No defect';
const QUIZ_ONLY = Object.entries(SPOT_LABELS)
  .filter(([label, rule]) => rule === null && label !== NO_DEFECT)
  .map(([label]) => label);

/** Story-quality rules the levels teach; Fix and Spot together must exercise each one. */
const TAUGHT_RULES = [
  'so-that',
  'so-that-wording',
  'uniform',
  'atomic',
  'minimal',
  'problem-oriented',
  'unambiguous',
  'too-big',
  'ac-one-outcome',
  'ac-structure',
];

const answerText = (c: SpotChallenge) => c.options.find((o) => o.id === c.answer)?.text ?? '';

/** True when the correct option is strictly longer than every other option. */
function answerIsLongest(c: SpotChallenge): boolean {
  const mine = answerText(c).length;
  return c.options.every((o) => o.id === c.answer || o.text.length < mine);
}

/** All coach findings for a Spot item: its story and, when present, its criteria. */
function spotFindings(c: SpotChallenge): string[] {
  return [...ids(checkStory(c.story, OPTS)), ...(c.criteria !== undefined ? ids(checkCriteria(c.criteria)) : [])];
}

describe('challenge files', () => {
  it('has exactly fix, spot, split and prioritise files', () => {
    expect(Object.keys(files).sort()).toEqual([
      '/content/challenges/fix.json',
      '/content/challenges/prioritise.json',
      '/content/challenges/split.json',
      '/content/challenges/spot.json',
    ]);
  });

  it('loads 6 fix, 8 spot, 2 split and 2 prioritise challenges', () => {
    const counts = load().reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.kind]: (acc[c.kind] ?? 0) + 1 }), {});
    expect(counts).toEqual({ fix: 6, spot: 8, split: 2, prioritise: 2 });
  });

  it('ids are short kebab-case and unique; titles are short', () => {
    const all = load();
    expect(all.length).toBeGreaterThan(0);
    for (const c of all) {
      expect(c.id, c.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(c.id.length, c.id).toBeLessThanOrEqual(24);
      expect(c.title.length, `${c.id}: title`).toBeLessThanOrEqual(40);
    }
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
  });
});

describe('fix the story', () => {
  it('every fix challenge has a rule and a hand-written answer here, and they match the content', () => {
    const got = fixes().map((c) => c.id);
    expect(got.sort()).toEqual(Object.keys(FIX_RULE).sort());
    expect(Object.keys(PASSING_ANSWER).sort()).toEqual(Object.keys(FIX_RULE).sort());
  });

  it('each challenge is about a different rule', () => {
    const rules = Object.values(FIX_RULE);
    expect(new Set(rules).size).toBe(rules.length);
  });

  describe.each(Object.entries(FIX_RULE))('%s', (id, rule) => {
    const get = () => fixes().find((c) => c.id === id)!;

    it(`the starter fails on ${rule}, and any other finding is one the challenge also gates`, () => {
      const c = get();
      const found = ids(checkStory(c.starter, OPTS));
      expect(found).toContain(rule);
      for (const id of found) expect([rule, ...(c.mustClear ?? [])], `${id} on the starter`).toContain(id);
    });

    it('the starter does not pass the coach (honouring mustClear)', () => {
      const c = get();
      expect(passes(checkStory(c.starter, OPTS), c.mustClear)).toBe(false);
    });

    it('mustClear starts with the rule when it is only a hint, and is left out otherwise', () => {
      const c = get();
      if (getRule(rule).severity === 'hint') expect(c.mustClear?.[0]).toBe(rule);
      else expect(c.mustClear).toBeUndefined();
    });

    it('lazy edits that only swap the join or the screen word still fail', () => {
      const c = get();
      for (const story of LAZY_EDITS[id] ?? []) {
        expect(passes(checkStory(story, OPTS), c.mustClear), story).toBe(false);
      }
    });

    it('a hand-written answer passes with no findings at all', () => {
      const c = get();
      const findings = checkStory(PASSING_ANSWER[id], OPTS);
      expect(ids(findings)).toEqual([]);
      expect(passes(findings, c.mustClear)).toBe(true);
    });

    it('the prompt and the explanation are 1-2 sentences each', () => {
      const c = get();
      expect(sentenceCount(c.prompt), c.prompt).toBeGreaterThanOrEqual(1);
      expect(sentenceCount(c.prompt), c.prompt).toBeLessThanOrEqual(2);
      expect(sentenceCount(c.explain), c.explain).toBeGreaterThanOrEqual(1);
      expect(sentenceCount(c.explain), c.explain).toBeLessThanOrEqual(2);
    });
  });
});

describe('spot the problem', () => {
  it('every option is a known defect label, with 3-4 options per item', () => {
    for (const c of spots()) {
      expect(c.options.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.options.length, c.id).toBeLessThanOrEqual(4);
      for (const o of c.options) expect(Object.keys(SPOT_LABELS), `${c.id}: "${o.text}"`).toContain(o.text);
    }
  });

  it('the coach agrees with each answer: it finds the named rule and nothing else', () => {
    for (const c of spots()) {
      const rule = SPOT_LABELS[answerText(c)];
      const expected = rule === null ? [] : [rule];
      // A story written for a developer is not valuable on its own, and the coach also asks who benefits.
      const found = spotFindings(c).filter((id) => !(c.id === 'payee-storage' && id === 'role'));
      expect(found, `${c.id} (${answerText(c)})`).toEqual(expected);
    }
  });

  it('no distractor names a rule the coach finds, so only one option is right', () => {
    for (const c of spots()) {
      const found = spotFindings(c);
      for (const o of c.options) {
        if (o.id === c.answer) continue;
        const rule = SPOT_LABELS[o.text];
        if (rule) expect(found, `${c.id}: distractor "${o.text}"`).not.toContain(rule);
      }
    }
  });

  it('has at least one "No defect" answer and at least two quiz-only answers', () => {
    const answers = spots().map(answerText);
    expect(answers).toContain(NO_DEFECT);
    expect(answers.filter((a) => QUIZ_ONLY.includes(a)).length).toBeGreaterThanOrEqual(2);
  });

  it('every item offers "No defect" or a quiz-only option the coach cannot check', () => {
    for (const c of spots()) {
      expect(c.options.some((o) => SPOT_LABELS[o.text] === null), c.id).toBe(true);
    }
  });

  it('the correct option is strictly longest in at most a third of items', () => {
    const items = spots();
    const longest = items.filter(answerIsLongest).map((c) => c.id);
    expect(longest.length, `answer is longest in: ${longest.join(', ')}`).toBeLessThanOrEqual(Math.floor(items.length / 3));
  });

  it('no answer position holds more than 40% of answers', () => {
    const items = spots();
    const counts = new Map<number, number>();
    for (const c of items) {
      const i = c.options.findIndex((o) => o.id === c.answer);
      counts.set(i, (counts.get(i) ?? 0) + 1);
    }
    for (const [i, n] of counts) {
      expect(n / items.length, `position ${i} holds ${n} of ${items.length}`).toBeLessThanOrEqual(0.4);
    }
  });

  it('Fix and Spot together exercise every story-quality rule the levels teach', () => {
    const covered = new Set([
      ...Object.values(FIX_RULE),
      ...spots()
        .map((c) => SPOT_LABELS[answerText(c)])
        .filter((r): r is string => r !== null),
    ]);
    for (const rule of TAUGHT_RULES) expect(covered.has(rule), rule).toBe(true);
  });
});

describe('split the epic', () => {
  it('each epic has 5-7 cards and 2-3 slices labelled "Slice 1: ...", "Slice 2: ..." in order', () => {
    for (const c of splits()) {
      expect(c.cards.length, c.id).toBeGreaterThanOrEqual(5);
      expect(c.cards.length, c.id).toBeLessThanOrEqual(7);
      expect(c.slices.length, c.id).toBeGreaterThanOrEqual(2);
      expect(c.slices.length, c.id).toBeLessThanOrEqual(3);
      c.slices.forEach((s, i) => expect(s.label, `${c.id}/${s.id}`).toMatch(new RegExp(`^Slice ${i + 1}: \\S`)));
    }
  });

  it('the answer uses every card exactly once', () => {
    for (const c of splits()) {
      const placed = Object.values(c.answer).flat();
      expect(placed.slice().sort(), c.id).toEqual(c.cards.map((x) => x.id).sort());
    }
  });

  it('every slice gets at least two cards, so each one cuts through more than one layer', () => {
    for (const c of splits()) {
      for (const s of c.slices) expect(c.answer[s.id]?.length ?? 0, `${c.id}/${s.id}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('cards are not listed in answer order, so the pool does not give the answer away', () => {
    for (const c of splits()) {
      const answerOrder = c.slices.flatMap((s) => c.answer[s.id]);
      expect(c.cards.map((x) => x.id), c.id).not.toEqual(answerOrder);
    }
  });

  // Parked item 1: a card that repeats its slice's label can be matched by word, not by meaning.
  const labelWords = (label: string) =>
    label
      .replace(/^Slice \d+:\s*/, '')
      .toLowerCase()
      .replace(/[^a-z0-9' ]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  const runsOf3 = (words: string[]) => words.slice(0, -2).map((_, i) => words.slice(i, i + 3).join(' '));

  it('no card contains its own slice label', () => {
    for (const c of splits()) {
      for (const s of c.slices) {
        const label = labelWords(s.label).join(' ');
        for (const cardId of c.answer[s.id] ?? []) {
          const card = c.cards.find((x) => x.id === cardId)!;
          expect(labelWords(card.text).join(' '), `${c.id}/${cardId} repeats "${label}"`).not.toContain(label);
        }
      }
    }
  });

  it('no card contains 3 or more consecutive words from any slice label', () => {
    for (const c of splits()) {
      for (const card of c.cards) {
        const text = ` ${labelWords(card.text).join(' ')} `;
        for (const s of c.slices) {
          for (const run of runsOf3(labelWords(s.label))) {
            expect(text.includes(` ${run} `), `${c.id}/${card.id} echoes "${run}" from ${s.id}`).toBe(false);
          }
        }
      }
    }
  });

  it('the epic is a full story and the explanation says why a horizontal split is wrong', () => {
    for (const c of splits()) {
      expect(ids(checkStory(c.epic, OPTS)), c.id).not.toContain('so-that');
      expect(c.explain, c.id).toMatch(/horizontal/i);
    }
  });
});

describe('prioritise the backlog', () => {
  it('each brief has 6-7 items and names its capacity in points', () => {
    for (const c of prioritises()) {
      expect(c.items.length, c.id).toBeGreaterThanOrEqual(6);
      expect(c.items.length, c.id).toBeLessThanOrEqual(7);
      expect(c.brief, c.id).toContain(`${c.capacity} points`);
    }
  });

  it('the required Musts fit capacity, and the whole backlog does not', () => {
    for (const c of prioritises()) {
      const pts = new Map(c.items.map((x) => [x.id, x.points]));
      const required = c.requiredMust.reduce((n, id) => n + (pts.get(id) ?? 0), 0);
      const all = c.items.reduce((n, x) => n + x.points, 0);
      expect(required, c.id).toBeLessThanOrEqual(c.capacity);
      expect(all, c.id).toBeGreaterThan(c.capacity);
    }
  });

  it('at least one tempting non-Must would break capacity if marked Must', () => {
    for (const c of prioritises()) {
      const pts = new Map(c.items.map((x) => [x.id, x.points]));
      const required = c.requiredMust.reduce((n, id) => n + (pts.get(id) ?? 0), 0);
      const breakers = c.items.filter((x) => !c.requiredMust.includes(x.id) && required + x.points > c.capacity);
      expect(breakers.length, c.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('exactly the required Musts carry a mustReason', () => {
    for (const c of prioritises()) {
      for (const x of c.items) {
        expect(x.mustReason !== undefined, `${c.id}/${x.id}`).toBe(c.requiredMust.includes(x.id));
      }
    }
  });

  it('the brief explains MoSCoW', () => {
    for (const c of prioritises()) {
      expect(c.brief, c.id).toMatch(/MoSCoW/);
      expect(c.brief, c.id).toMatch(/Must have.*Should have.*Could have.*Won’t have/);
    }
  });
});

const EM_DASH = '\u2014';
const EN_DASH = '\u2013';
const EMOJI = /\p{Extended_Pictographic}/u;
const MARKS = /\b(IIBA|BABOK|CBAP|CCBA|ECBA)\b/i;
// Real names as whole words; case-sensitive only for ordinary words like Visa (src/test/realNames.ts).
const REAL_NAMES = BANKS_AND_REGULATORS;
const ALL_CAPS = /\b[A-Z]{2,}\b/g;
const ACRONYMS = new Set(['ID', 'WCAG', 'PDF']);
const US_SPELLING = /\b(color|colors|favorite|behavior|center|checking account|paycheck|paychecks)\b/i;
// Hype and filler the voice guide rules out.
const HYPE = /\b(amazing|awesome|super|seamless|game-changing|revolutionary|blazing)\b/i;

describe.each(Object.entries(files))('%s copy', (_key, data) => {
  it('has no em or en dash, emoji, certification marks, real bank names, hype or US spellings', () => {
    for (const { path, value } of strings(data)) {
      expect(value.includes(EM_DASH), `${path}: em dash`).toBe(false);
      expect(value.includes(EN_DASH), `${path}: en dash`).toBe(false);
      expect(EMOJI.test(value), `${path}: emoji`).toBe(false);
      expect(MARKS.test(value), `${path}: certification mark`).toBe(false);
      expect(findRealName(value, REAL_NAMES), `${path}: real name`).toBeNull();
      expect(US_SPELLING.test(value), `${path}: US spelling "${value.match(US_SPELLING)?.[0]}"`).toBe(false);
      expect(HYPE.test(value), `${path}: hype "${value.match(HYPE)?.[0]}"`).toBe(false);
      const caps = (value.match(ALL_CAPS) ?? []).filter((w) => !ACRONYMS.has(w));
      expect(caps, `${path}: all-caps`).toEqual([]);
    }
  });
});
