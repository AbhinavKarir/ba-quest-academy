import { describe, it, expect } from 'vitest';
import type { Reference } from './schema';
import { parseLevels, parseExpert, validateBadges, loadLevels, getLevel, loadExpert } from './levels';

const refs: Reference[] = [
  { id: 'r1', apa: 'Some, A. (2020). Title.', url: 'https://example.com/x', openAccess: true, verified: true },
];

function level(n: number, over: Record<string, unknown> = {}) {
  return {
    id: `level-${n}`,
    n,
    title: `Level ${n}`,
    skill: 'Writing a card',
    scenario: 'Checking an account balance',
    jobAnchor: 'Analysts write cards.',
    lesson: ['One short paragraph.', 'Another short paragraph.'],
    examples: {
      good: { story: 'As a client, I want to see my balance, so that I know what I can spend.', why: 'Has all three parts.' },
      bad: { story: 'See balance.', why: 'Missing the role.', expectRule: 'well-formed' },
    },
    research: { text: 'Short note on the research.', sourceId: 'r1' },
    tasks: [{ id: `t${n}`, prompt: 'Write a story.', kind: 'story' }],
    quiz: [1, 2, 3].map((q) => ({
      id: `q${q}`,
      prompt: `Question ${q}?`,
      options: [
        { id: 'a', text: 'First' },
        { id: 'b', text: 'Second' },
      ],
      answer: 'a',
      explain: 'Because.',
    })),
    badge: { id: `badge-${n}`, name: `Badge ${n}`, reason: 'You passed.' },
    ...over,
  };
}
const key = (n: number) => `content/levels/level-${n}.json`;
const files = (...ls: Record<string, unknown>[]) =>
  Object.fromEntries(ls.map((l) => [key(l.n as number), l]));
const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

describe('parseLevels', () => {
  it('loads a valid set sorted by n', () => {
    const out = parseLevels(files(level(2), level(1)), refs);
    expect(out.map((l) => l.n)).toEqual([1, 2]);
  });
  it('accepts an empty set', () => {
    expect(parseLevels({}, refs)).toEqual([]);
  });
  it('names the file and field for a schema error', () => {
    const bad = level(1, { title: '' });
    expect(() => parseLevels(files(bad), refs)).toThrow(/content\/levels\/level-1\.json: title/);
  });
  it('rejects a duplicate id', () => {
    const a = level(1);
    const b = level(2, { id: 'level-1' });
    expect(() => parseLevels(files(a, b), refs)).toThrow(/duplicate id "level-1"/);
  });
  it('rejects a duplicate n', () => {
    const a = level(1);
    const b = level(1, { id: 'other' });
    const input = { [key(1)]: a, 'content/levels/other.json': b };
    expect(() => parseLevels(input, refs)).toThrow(/duplicate n 1/);
  });
  it('rejects a gap in n', () => {
    expect(() => parseLevels(files(level(1), level(3)), refs)).toThrow(/gap in n/i);
  });
  it('rejects levels that do not start at 1', () => {
    expect(() => parseLevels(files(level(2)), refs)).toThrow(/gap in n/i);
  });
  it('rejects an unknown research source', () => {
    const bad = level(1, { research: { text: 'x', sourceId: 'nope' } });
    expect(() => parseLevels(files(bad), refs)).toThrow(/research\.sourceId "nope"/);
  });
  it('accepts known lessonSources', () => {
    expect(parseLevels(files(level(1, { lessonSources: ['r1'] })), refs)[0].lessonSources).toEqual(['r1']);
  });
  it('rejects an unknown lesson source, naming the file and index', () => {
    const bad = level(1, { lessonSources: ['r1', 'nope'] });
    expect(() => parseLevels(files(bad), refs)).toThrow(
      /content\/levels\/level-1\.json: lessonSources\[1\] "nope" is not in references\.json/,
    );
  });
  it('rejects an empty lessonSources list', () => {
    const bad = level(1, { lessonSources: [] });
    expect(() => parseLevels(files(bad), refs)).toThrow(/content\/levels\/level-1\.json: lessonSources/);
  });
  it('rejects a quiz that is not 3 questions', () => {
    const l = level(1);
    const bad = level(1, { quiz: l.quiz.slice(0, 2) });
    expect(() => parseLevels(files(bad), refs)).toThrow(/quiz must have exactly 3 questions/);
  });
  it('rejects an answer that is not an option id, naming the path', () => {
    const l = level(2);
    const quiz = l.quiz.map((q, i) => (i === 1 ? { ...q, answer: 'c' } : q));
    expect(() => parseLevels(files(level(1), level(2, { quiz })), refs)).toThrow(
      'content/levels/level-2.json: quiz[1].answer "c" is not one of the option ids',
    );
  });
  it('rejects duplicate option ids within a question', () => {
    const l = level(1);
    const quiz = l.quiz.map((q, i) =>
      i === 0 ? { ...q, options: [{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }] } : q,
    );
    expect(() => parseLevels(files(level(1, { quiz })), refs)).toThrow(/quiz\[0\]\.options.*duplicate/);
  });
  it('rejects duplicate quiz question ids and duplicate task ids', () => {
    const l = level(1);
    const quiz = l.quiz.map((q) => ({ ...q, id: 'same' }));
    expect(() => parseLevels(files(level(1, { quiz })), refs)).toThrow(/duplicate quiz question id "same"/);
    const tasks = [
      { id: 't', prompt: 'p', kind: 'story' },
      { id: 't', prompt: 'p', kind: 'story' },
    ];
    expect(() => parseLevels(files(level(1, { tasks })), refs)).toThrow(/duplicate task id "t"/);
  });
  it('rejects empty tasks', () => {
    expect(() => parseLevels(files(level(1, { tasks: [] })), refs)).toThrow(/tasks must have at least 1 task/);
  });
  it('limits the lesson to 180 words across paragraphs', () => {
    const ok = level(1, { lesson: [words(90), words(90)] });
    expect(() => parseLevels(files(ok), refs)).not.toThrow();
    const bad = level(1, { lesson: [words(90), `  ${words(91)}  `] });
    expect(() => parseLevels(files(bad), refs)).toThrow(/lesson.*181 words.*180/);
  });
  it('limits the research text to 60 words', () => {
    const bad = level(1, { research: { text: words(61), sourceId: 'r1' } });
    expect(() => parseLevels(files(bad), refs)).toThrow(/research\.text.*60/);
  });
  it('rejects an expectRule that is not a coach rule', () => {
    const l = level(1);
    const bad = level(1, { examples: { ...l.examples, bad: { ...l.examples.bad, expectRule: 'nope' } } });
    expect(() => parseLevels(files(bad), refs)).toThrow(/examples\.bad\.expectRule "nope"/);
  });
});

describe('task mustClear', () => {
  it('accepts coach rule ids', () => {
    const tasks = [{ id: 't', prompt: 'p', kind: 'story', mustClear: ['too-big', 'atomic'] }];
    expect(parseLevels(files(level(1, { tasks })), refs)[0].tasks[0].mustClear).toEqual(['too-big', 'atomic']);
  });
  it('rejects an id that is not a coach rule, naming the file and path', () => {
    const tasks = [
      { id: 't', prompt: 'p', kind: 'story' },
      { id: 'u', prompt: 'p', kind: 'story', mustClear: ['too-big', 'nope'] },
    ];
    expect(() => parseLevels(files(level(1, { tasks })), refs)).toThrow(
      'content/levels/level-1.json: tasks[1].mustClear[1] "nope" is not a coach rule id',
    );
  });
  it('rejects an empty mustClear list', () => {
    const tasks = [{ id: 't', prompt: 'p', kind: 'story', mustClear: [] }];
    expect(() => parseLevels(files(level(1, { tasks })), refs)).toThrow(/tasks\[0\]\.mustClear/);
  });
});

describe('strict objects and key names', () => {
  it('rejects a typo on an optional field', () => {
    const tasks = [{ id: 't', prompt: 'p', kind: 'story', startr: 'x' }];
    expect(() => parseLevels(files(level(1, { tasks })), refs)).toThrow(
      /content\/levels\/level-1\.json: tasks\[0\] .*startr/,
    );
  });
  it('rejects a stray top-level key', () => {
    expect(() => parseLevels(files(level(1, { extra: 1 })), refs)).toThrow(
      /content\/levels\/level-1\.json: .*extra/,
    );
  });
  it('strips the leading slash from glob keys', () => {
    expect(() => parseLevels({ '/content/levels/level-1.json': level(1, { title: '' }) }, refs)).toThrow(
      /^content\/levels\/level-1\.json: title/,
    );
  });
  it('reports several issues, one per line', () => {
    expect(() => parseLevels(files(level(1, { title: '', skill: '' })), refs)).toThrow(/title.*\n.*skill/);
  });
});

describe('parseExpert', () => {
  const item = (id: string) => ({
    id,
    story: 'As a client, I want x.',
    options: [
      { id: 'a', text: 'One' },
      { id: 'b', text: 'Two' },
    ],
    answer: 'a',
    explain: 'Because.',
  });
  const expert = { intro: 'Spot the defect.', items: [item('i1'), item('i2')], badge: { id: 'expert', name: 'Expert', reason: 'Done.' } };

  it('accepts valid data', () => {
    expect(parseExpert(expert).items).toHaveLength(2);
  });
  it('rejects an answer not among options', () => {
    const bad = { ...expert, items: [{ ...item('i1'), answer: 'z' }] };
    expect(() => parseExpert(bad)).toThrow(/items\[0\]\.answer "z" is not one of the option ids/);
  });
  it('rejects duplicate item ids and duplicate option ids', () => {
    expect(() => parseExpert({ ...expert, items: [item('i1'), item('i1')] })).toThrow(/duplicate item id "i1"/);
    const dup = { ...item('i1'), options: [{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }] };
    expect(() => parseExpert({ ...expert, items: [dup] })).toThrow(/duplicate/);
  });
  it('rejects empty items', () => {
    expect(() => parseExpert({ ...expert, items: [] })).toThrow(/items/);
  });
});

describe('validateBadges', () => {
  const expert = { intro: 'i', items: [], badge: { id: 'expert', name: 'E', reason: 'r' } };
  it('passes with distinct ids', () => {
    const ls = parseLevels(files(level(1), level(2)), refs);
    expect(() => validateBadges(ls, expert)).not.toThrow();
  });
  it('rejects a duplicate level badge id', () => {
    const ls = parseLevels(files(level(1), level(2, { badge: { id: 'badge-1', name: 'x', reason: 'y' } })), refs);
    expect(() => validateBadges(ls, expert)).toThrow(/duplicate badge id "badge-1"/);
  });
  it('rejects a clash with the expert badge', () => {
    const ls = parseLevels(files(level(1, { badge: { id: 'expert', name: 'x', reason: 'y' } })), refs);
    expect(() => validateBadges(ls, expert)).toThrow(/duplicate badge id "expert"/);
  });
});

describe('loaders over the real content files', () => {
  it('loadLevels returns an array and is memoized', () => {
    expect(loadLevels()).toBe(loadLevels());
  });
  it('getLevel returns undefined for an unknown id', () => {
    expect(getLevel('nope')).toBeUndefined();
  });
  it('loadExpert returns the expert content and is memoized', () => {
    expect(loadExpert()).toBe(loadExpert());
    expect(loadExpert().items.length).toBeGreaterThan(0);
  });
});
