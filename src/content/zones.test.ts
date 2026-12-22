import { describe, it, expect } from 'vitest';
import type { Reference } from './schema';
import { parseChallenges, loadChallenges } from './challenges';
import { parseCases, loadCases } from './cases';
import { parseGlossary, parseInterview, parseTemplates, loadGlossary, loadInterview, loadTemplates } from './toolkit';
import { parseSite, loadSite } from './site';
import { required } from './zoneShared';

const refs: Reference[] = [
  { id: 'r1', apa: 'Some, A. (2020). Title.', url: 'https://example.com/x', openAccess: true, verified: true },
];

const opt = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `o${i}`, text: `Option ${i}` }));

const fix = (over: Record<string, unknown> = {}) => ({
  id: 'fix-1', kind: 'fix', title: 'Fix it', prompt: 'Rewrite.', starter: 'See balance.', explain: 'Because.', ...over,
});
const spot = (over: Record<string, unknown> = {}) => ({
  id: 'spot-1', kind: 'spot', title: 'Spot it', story: 'A story.', options: opt(3), answer: 'o1', explain: 'Because.', ...over,
});
const split = (over: Record<string, unknown> = {}) => ({
  id: 'split-1', kind: 'split', title: 'Split it', epic: 'A big epic.',
  cards: ['a', 'b', 'c', 'd'].map((id) => ({ id, text: `Card ${id}` })),
  slices: [{ id: 's1', label: 'First' }, { id: 's2', label: 'Second' }],
  answer: { s1: ['a', 'b'], s2: ['c', 'd'] },
  explain: 'Because.', ...over,
});
const prio = (over: Record<string, unknown> = {}) => ({
  id: 'prio-1', kind: 'prioritise', title: 'Prioritise', brief: 'A brief.', capacity: 10,
  items: [1, 2, 3, 4, 5].map((n) => ({ id: `i${n}`, text: `Item ${n}`, points: n })),
  requiredMust: ['i1', 'i2'], explain: 'Because.', ...over,
});
const challengeFiles = (over: Record<string, unknown> = {}) => ({
  '/content/challenges/fix.json': { items: [fix()] },
  '/content/challenges/spot.json': { items: [spot()] },
  '/content/challenges/split.json': { items: [split()] },
  '/content/challenges/prioritise.json': { items: [prio()] },
  ...over,
});

describe('parseChallenges', () => {
  it('returns [] when there are no files', () => {
    expect(parseChallenges({})).toEqual([]);
  });
  it('orders fix, spot, split, prioritise then item order', () => {
    const files = {
      '/content/challenges/prioritise.json': { items: [prio()] },
      '/content/challenges/fix.json': { items: [fix({ id: 'fix-2' }), fix()] },
      '/content/challenges/split.json': { items: [split()] },
      '/content/challenges/spot.json': { items: [spot()] },
    };
    expect(parseChallenges(files).map((c) => c.id)).toEqual(['fix-2', 'fix-1', 'spot-1', 'split-1', 'prio-1']);
  });
  it('accepts a full valid set', () => {
    expect(parseChallenges(challengeFiles())).toHaveLength(4);
  });
  it('rejects a stray key, naming the file', () => {
    const files = challengeFiles({ '/content/challenges/fix.json': { items: [fix({ extra: 1 })] } });
    expect(() => parseChallenges(files)).toThrow(/^content\/challenges\/fix\.json: items\[0\]/);
  });
  it('rejects a kind that does not match the file', () => {
    const files = challengeFiles({ '/content/challenges/fix.json': { items: [spot()] } });
    expect(() => parseChallenges(files)).toThrow(/content\/challenges\/fix\.json: items\[0\]/);
  });
  it('rejects an unknown file name', () => {
    expect(() => parseChallenges({ '/content/challenges/extra.json': { items: [] } })).toThrow(
      /content\/challenges\/extra\.json: .*fix, spot, split, prioritise/,
    );
  });
  it('rejects an id repeated across files', () => {
    const files = challengeFiles({ '/content/challenges/spot.json': { items: [spot({ id: 'fix-1' })] } });
    expect(() => parseChallenges(files)).toThrow(/duplicate id "fix-1" \(also in content\/challenges\/fix\.json\)/);
  });
  it('limits messages to 5 issues', () => {
    const bad = spot({ title: '', story: '', explain: '', answer: '', id: '', options: [] });
    let msg = '';
    try {
      parseChallenges(challengeFiles({ '/content/challenges/spot.json': { items: [bad] } }));
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg.split('\n').length).toBeLessThanOrEqual(5);
  });

  describe('fix', () => {
    it('accepts known mustClear ids', () => {
      const files = challengeFiles({ '/content/challenges/fix.json': { items: [fix({ mustClear: ['well-formed'] })] } });
      expect(parseChallenges(files)[0]).toMatchObject({ mustClear: ['well-formed'] });
    });
    it('rejects an unknown mustClear id', () => {
      const files = challengeFiles({ '/content/challenges/fix.json': { items: [fix({ mustClear: ['nope'] })] } });
      expect(() => parseChallenges(files)).toThrow(/items\[0\]\.mustClear\[0\] "nope" is not a coach rule id/);
    });
  });

  describe('spot', () => {
    const run = (over: Record<string, unknown>) =>
      parseChallenges({ '/content/challenges/spot.json': { items: [spot(over)] } });
    it('accepts 4 options and optional criteria', () => {
      expect(run({ options: opt(4), criteria: 'Given x' })).toHaveLength(1);
    });
    it('rejects 2 or 5 options', () => {
      expect(() => run({ options: opt(2) })).toThrow(/options/);
      expect(() => run({ options: opt(5) })).toThrow(/options/);
    });
    it('rejects an answer outside the options', () => {
      expect(() => run({ answer: 'zzz' })).toThrow(/answer "zzz" is not one of the option ids/);
    });
    it('rejects duplicate option ids', () => {
      const options = [{ id: 'o0', text: 'a' }, { id: 'o0', text: 'b' }, { id: 'o1', text: 'c' }];
      expect(() => run({ options })).toThrow(/duplicate option id "o0"/);
    });
  });

  describe('split', () => {
    const run = (over: Record<string, unknown>) =>
      parseChallenges({ '/content/challenges/split.json': { items: [split(over)] } });
    it('rejects a missing card', () => {
      expect(() => run({ answer: { s1: ['a', 'b'], s2: ['c'] } })).toThrow(/does not place card "d"/);
    });
    it('rejects a duplicated card', () => {
      expect(() => run({ answer: { s1: ['a', 'b'], s2: ['b', 'c', 'd'] } })).toThrow(/places card "b" 2 times/);
    });
    it('rejects an unknown card in the answer', () => {
      expect(() => run({ answer: { s1: ['a', 'b', 'x'], s2: ['c', 'd'] } })).toThrow(/"x" is not a card id/);
    });
    it('rejects answer keys that are not exactly the slice ids', () => {
      expect(() => run({ answer: { s1: ['a', 'b'], s2: ['c', 'd'], s3: [] } })).toThrow(/"s3" is not a slice id/);
      expect(() => run({ answer: { s1: ['a', 'b', 'c', 'd'] } })).toThrow(/missing slice "s2"/);
    });
    it('rejects an empty slice', () => {
      expect(() => run({ answer: { s1: ['a', 'b', 'c', 'd'], s2: [] } })).toThrow(/answer\.s2 must place at least 1 card/);
    });
    it('enforces 4-8 cards and 2-4 slices', () => {
      expect(() => run({ cards: split().cards.slice(0, 3), answer: { s1: ['a'], s2: ['b', 'c'] } })).toThrow(/cards/);
      expect(() => run({ slices: [{ id: 's1', label: 'x' }], answer: { s1: ['a', 'b', 'c', 'd'] } })).toThrow(/slices/);
    });
  });

  describe('prioritise', () => {
    const run = (over: Record<string, unknown>) =>
      parseChallenges({ '/content/challenges/prioritise.json': { items: [prio(over)] } });
    it('rejects a requiredMust id not among items', () => {
      expect(() => run({ requiredMust: ['i1', 'zzz'] })).toThrow(/requiredMust\[1\] "zzz" is not one of the item ids/);
    });
    it('rejects an empty requiredMust', () => {
      expect(() => run({ requiredMust: [] })).toThrow(/requiredMust must list at least 1 item id/);
    });
    it('rejects required points over capacity', () => {
      expect(() => run({ capacity: 2 })).toThrow(/needs 3 points but capacity is 2/);
    });
    it('accepts required points equal to capacity', () => {
      expect(run({ capacity: 3 })).toHaveLength(1);
    });
    it('rejects non-positive or fractional points and capacity', () => {
      const items = prio().items.map((x, i) => (i === 0 ? { ...x, points: 0 } : x));
      expect(() => run({ items })).toThrow(/points/);
      expect(() => run({ capacity: 0 })).toThrow(/capacity/);
      expect(() => run({ capacity: 2.5 })).toThrow(/capacity/);
    });
    it('enforces 5-8 items', () => {
      expect(() => run({ items: prio().items.slice(0, 4) })).toThrow(/items/);
    });
  });
});

const stakeholder = (n: number) => ({ name: `Person ${n}`, role: 'Role', quote: 'A quote.' });
const modelEntry = { story: 'As a client, I want x, so that y.', criteria: 'Given a, when b, then c.', why: 'Because.' };
const caseStudy = (over: Record<string, unknown> = {}) => ({
  id: 'case-1', title: 'Case', scenario: 'Scenario.', brief: ['Brief.'],
  stakeholders: [stakeholder(1), stakeholder(2)],
  task: { prompt: 'Write.', kind: 'story+criteria', count: 2 },
  model: [modelEntry, modelEntry], sources: ['r1'], ...over,
});
const caseFiles = (...cs: Record<string, unknown>[]) =>
  Object.fromEntries(cs.map((c) => [`/content/cases/${c.id as string}.json`, c]));

describe('parseCases', () => {
  it('returns [] when none', () => {
    expect(parseCases({}, refs)).toEqual([]);
  });
  it('sorts by filename', () => {
    const out = parseCases(caseFiles(caseStudy({ id: 'b-case' }), caseStudy({ id: 'a-case' })), refs);
    expect(out.map((c) => c.id)).toEqual(['a-case', 'b-case']);
  });
  it('rejects a stray key, naming the file', () => {
    expect(() => parseCases(caseFiles(caseStudy({ extra: 1 })), refs)).toThrow(/^content\/cases\/case-1\.json: /);
  });
  it('enforces 2-4 stakeholders', () => {
    expect(() => parseCases(caseFiles(caseStudy({ stakeholders: [stakeholder(1)] })), refs)).toThrow(/stakeholders/);
    const five = [1, 2, 3, 4, 5].map(stakeholder);
    expect(() => parseCases(caseFiles(caseStudy({ stakeholders: five })), refs)).toThrow(/stakeholders/);
  });
  it('requires task.count 2 or 3', () => {
    const task = { prompt: 'Write.', kind: 'story+criteria', count: 4 };
    expect(() => parseCases(caseFiles(caseStudy({ task })), refs)).toThrow(/task\.count/);
  });
  it('requires model length to equal task.count', () => {
    expect(() => parseCases(caseFiles(caseStudy({ model: [modelEntry] })), refs)).toThrow(
      /model has 1 entries but task\.count is 2/,
    );
  });
  it('accepts count 3 with 3 model entries', () => {
    const task = { prompt: 'Write.', kind: 'story+criteria', count: 3 };
    expect(parseCases(caseFiles(caseStudy({ task, model: [modelEntry, modelEntry, modelEntry] })), refs)).toHaveLength(1);
  });
  it('requires non-empty sources that exist', () => {
    expect(() => parseCases(caseFiles(caseStudy({ sources: [] })), refs)).toThrow(/sources/);
    expect(() => parseCases(caseFiles(caseStudy({ sources: ['r1', 'nope'] })), refs)).toThrow(
      /content\/cases\/case-1\.json: sources\[1\] "nope" is not in references\.json/,
    );
  });
  it('accepts an optional compareNote and rejects an empty one', () => {
    const out = parseCases(caseFiles(caseStudy({ compareNote: 'Story 2 depends on story 1.' })), refs);
    expect(out[0].compareNote).toBe('Story 2 depends on story 1.');
    expect(parseCases(caseFiles(caseStudy()), refs)[0].compareNote).toBeUndefined();
    expect(() => parseCases(caseFiles(caseStudy({ compareNote: '' })), refs)).toThrow(/compareNote/);
  });
  it('rejects a duplicate case id', () => {
    const files = { '/content/cases/a.json': caseStudy(), '/content/cases/b.json': caseStudy() };
    expect(() => parseCases(files, refs)).toThrow(/duplicate id "case-1"/);
  });
});

describe('parseGlossary', () => {
  it('accepts valid terms', () => {
    const data = { terms: [{ term: 'Epic', definition: 'Big.', sourceId: 'r1' }, { term: 'Story', definition: 'Small.' }] };
    expect(parseGlossary(data, refs)).toHaveLength(2);
  });
  it('rejects duplicate terms case-insensitively', () => {
    const data = { terms: [{ term: 'Epic', definition: 'a' }, { term: 'epic', definition: 'b' }] };
    expect(() => parseGlossary(data, refs)).toThrow(/content\/glossary\.json: terms\[1\]\.term is a duplicate term/);
  });
  it('rejects an unknown sourceId and a stray key', () => {
    expect(() => parseGlossary({ terms: [{ term: 'A', definition: 'b', sourceId: 'nope' }] }, refs)).toThrow(
      /terms\[0\]\.sourceId "nope" is not in references\.json/,
    );
    expect(() => parseGlossary({ terms: [{ term: 'A', definition: 'b', x: 1 }] }, refs)).toThrow(/terms\[0\]/);
  });
});

describe('parseInterview', () => {
  const q = { id: 'q1', question: 'Why?', answer: ['Because.'] };
  it('accepts valid questions', () => {
    expect(parseInterview({ questions: [q] }, refs)).toHaveLength(1);
  });
  it('rejects duplicate ids, unknown sources and an empty answer', () => {
    expect(() => parseInterview({ questions: [q, q] }, refs)).toThrow(/duplicate question id "q1"/);
    expect(() => parseInterview({ questions: [{ ...q, sourceId: 'nope' }] }, refs)).toThrow(/sourceId "nope"/);
    expect(() => parseInterview({ questions: [{ ...q, answer: [] }] }, refs)).toThrow(/answer/);
  });
});

describe('parseTemplates', () => {
  const t = { id: 't1', title: 'T', body: 'Body', note: 'Note' };
  it('accepts valid templates', () => {
    expect(parseTemplates({ templates: [t] })).toHaveLength(1);
  });
  it('rejects duplicates and stray keys', () => {
    expect(() => parseTemplates({ templates: [t, t] })).toThrow(/duplicate template id "t1"/);
    expect(() => parseTemplates({ templates: [{ ...t, x: 1 }] })).toThrow(/templates\[0\]/);
  });
});

describe('parseSite', () => {
  const site = (over: Record<string, unknown> = {}) => ({
    name: 'Abhinav Karir', linkedin: 'https://www.linkedin.com/in/abhinav-karir', email: null, photo: null,
    portfolio: 'https://abhinavkarir.github.io', bio: ['Hello.'], scope: 'A practice game.',
    lastUpdated: '2026-12-21', ...over,
  });
  it('accepts null email and photo', () => {
    expect(parseSite(site())).toMatchObject({ email: null, photo: null });
  });
  it('accepts an email and photo paths', () => {
    expect(parseSite(site({ email: 'a@b.ca', photo: 'images/me.jpg' })).email).toBe('a@b.ca');
    expect(parseSite(site({ photo: 'images/me.jpg' })).photo).toBe('images/me.jpg');
  });
  it('rejects a non-https linkedin', () => {
    expect(() => parseSite(site({ linkedin: 'http://linkedin.com/in/x' }))).toThrow(/content\/site\.json: linkedin/);
    expect(() => parseSite(site({ linkedin: 'linkedin.com/in/x' }))).toThrow(/linkedin/);
  });
  it('rejects a bad email and a bad photo path', () => {
    expect(() => parseSite(site({ email: 'not-an-email' }))).toThrow(/email/);
    expect(() => parseSite(site({ photo: '/images/me.jpg' }))).toThrow(/photo must start with/);
    expect(() => parseSite(site({ photo: 'me.jpg' }))).toThrow(/photo must start with/);
    expect(() => parseSite(site({ photo: 'https://x.com/me.jpg' }))).toThrow(/photo/);
  });
  it('rejects a stray key', () => {
    expect(() => parseSite(site({ extra: 1 }))).toThrow(/content\/site\.json/);
  });
  it('rejects a non-https portfolio and a malformed date', () => {
    expect(() => parseSite(site({ portfolio: 'http://x.example' }))).toThrow(/portfolio/);
    expect(() => parseSite(site({ lastUpdated: '21 Dec 2026' }))).toThrow(/lastUpdated/);
    expect(() => parseSite(site({ lastUpdated: '2026-13-40' }))).toThrow(/lastUpdated/);
  });
  it('requires the scope statement', () => {
    const { scope: _scope, ...rest } = site();
    expect(() => parseSite(rest)).toThrow(/scope/);
  });
});

describe('loaders while some content files are still to come', () => {
  it('loadChallenges and loadCases load the shipped files', () => {
    // Challenge and case content are covered in detail by challengeContent.test.ts and caseContent.test.ts.
    expect(loadChallenges().length).toBeGreaterThan(0);
    expect(loadCases()).toHaveLength(2);
  });
  it('memoizes', () => {
    expect(loadChallenges()).toBe(loadChallenges());
    expect(loadCases()).toBe(loadCases());
  });
  it('toolkit loaders load the shipped files and memoize', () => {
    // Toolkit content is covered in detail by toolkitContent.test.ts.
    expect(loadGlossary().length).toBeGreaterThan(0);
    expect(loadInterview().length).toBeGreaterThan(0);
    expect(loadTemplates().length).toBeGreaterThan(0);
    expect(loadGlossary()).toBe(loadGlossary());
    expect(loadInterview()).toBe(loadInterview());
    expect(loadTemplates()).toBe(loadTemplates());
  });
  it('the site loader loads the shipped file and memoizes', () => {
    expect(loadSite().name).toBe('Abhinav Karir');
    expect(loadSite()).toBe(loadSite());
  });
  it('required() names a missing content file', () => {
    expect(() => required({}, 'site.json')).toThrow('content/site.json is missing');
    expect(required({ '/content/site.json': { a: 1 } }, 'site.json')).toEqual({ a: 1 });
  });
});
