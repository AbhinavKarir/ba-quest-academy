import { describe, it, expect } from 'vitest';
import { loadGlossary, loadInterview, loadTemplates, type GlossaryTerm, type InterviewQA, type Template } from './toolkit';
import { loadReferences } from './load';
import { checkStory } from '../coach/checkStory';
import { checkCriteria, wellFormedCriteria } from '../coach/checkCriteria';
import { passes } from '../coach/summary';
import { BANKS_AND_REGULATORS, findRealName } from '../test/realNames';

// The three toolkit files, raw, so the copy checks see exactly what is on disk.
const files = import.meta.glob(['/content/glossary.json', '/content/interview.json', '/content/templates.json'], {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

const OPTS = { template: 'connextra-with-ends' } as const;

// Loaded inside each test, so a missing or broken file fails tests, not collection.
function glossary(): GlossaryTerm[] {
  const list = loadGlossary();
  expect(list.length, 'no glossary terms loaded').toBeGreaterThan(0);
  return list;
}
function interview(): InterviewQA[] {
  const list = loadInterview();
  expect(list.length, 'no interview questions loaded').toBeGreaterThan(0);
  return list;
}
function templates(): Template[] {
  const list = loadTemplates();
  expect(list.length, 'no templates loaded').toBeGreaterThan(0);
  return list;
}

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
  return text.split(/[.!?]["”']?(?:\s+|$)/).filter((s) => s.trim() !== '').length;
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Body lines with a leading "Label: " removed, so "Blocks: As a ..." reads as a story line. */
const lines = (body: string) => body.split('\n').map((l) => l.trim().replace(/^[A-Z][a-z ]*:\s+/, ''));
const storyLines = (body: string) => lines(body).filter((l) => /^As an? /.test(l));
const criterionLines = (body: string) => lines(body).filter((l) => /^Given /.test(l));
const isPlaceholder = (line: string) => /<[^>]+>/.test(line);

// ---------- Glossary ----------

describe('glossary', () => {
  it('has 20 to 30 terms', () => {
    const n = glossary().length;
    expect(n).toBeGreaterThanOrEqual(20);
    expect(n).toBeLessThanOrEqual(30);
  });

  it('terms are unique and alphabetised, ignoring case', () => {
    const keys = glossary().map((t) => t.term.trim().toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual([...keys].sort());
  });

  it('covers the vocabulary the levels teach', () => {
    const have = new Set(glossary().map((t) => t.term.toLowerCase()));
    const needed = [
      'User story', 'Role', 'Means', 'Ends', '3 Cs', 'Acceptance criteria', 'Given/When/Then',
      'INVEST', 'Independent', 'Negotiable', 'Valuable', 'Estimable', 'Small', 'Testable',
      'Atomic', 'Minimal', 'Problem-oriented', 'Unambiguous', 'Spike', 'Epic', 'Vertical slice',
      'MoSCoW', 'Non-functional requirement', 'Traceability', 'Backlog', 'Definition of done',
    ];
    for (const term of needed) expect(have.has(term.toLowerCase()), `missing "${term}"`).toBe(true);
  });

  it('each definition is 1 or 2 plain sentences of 40 words or fewer', () => {
    for (const t of glossary()) {
      const n = sentenceCount(t.definition);
      expect(n, `${t.term}: sentences`).toBeGreaterThanOrEqual(1);
      expect(n, `${t.term}: sentences`).toBeLessThanOrEqual(2);
      expect(words(t.definition), `${t.term}: words`).toBeLessThanOrEqual(40);
      expect(t.definition, `${t.term}: ends with a full stop`).toMatch(/\.$/);
    }
  });

  it('every sourceId exists in references.json', () => {
    const known = new Set(loadReferences().map((r) => r.id));
    for (const t of glossary()) if (t.sourceId) expect(known.has(t.sourceId), `${t.term}: ${t.sourceId}`).toBe(true);
  });

  it('terms that rest on a source cite the one the levels use, or a verified primary source', () => {
    const cite: Record<string, string> = {
      INVEST: 'wake2003',
      Independent: 'wake2003',
      Negotiable: 'wake2003',
      Valuable: 'wake2003',
      Estimable: 'wake2003',
      Small: 'wake2003',
      Testable: 'wake2003',
      Spike: 'wake2003',
      'Vertical slice': 'wake2003',
      'User story': 'lucassen2016',
      Role: 'lucassen2016',
      Means: 'lucassen2016',
      Ends: 'lucassen2016',
      Atomic: 'lucassen2016',
      Minimal: 'lucassen2016',
      'Problem-oriented': 'lucassen2016',
      Unambiguous: 'lucassen2016',
      '3 Cs': 'jeffries2001',
      'Acceptance criteria': 'jeffries2001',
      'Given/When/Then': 'north2006',
      MoSCoW: 'agilebusiness-moscow',
      Backlog: 'scrumguide2020',
      'Definition of done': 'scrumguide2020',
      Sprint: 'scrumguide2020',
      'Consumer-driven banking': 'canada2026cdb',
      WCAG: 'w3c2023wcag22',
    };
    const byTerm = new Map(glossary().map((t) => [t.term, t]));
    for (const [term, id] of Object.entries(cite)) {
      expect(byTerm.get(term)?.sourceId, term).toBe(id);
    }
  });

  it('consumer-driven banking stays restrained: not in force, rules proposed', () => {
    const t = glossary().find((x) => x.term === 'Consumer-driven banking');
    expect(t?.definition).toMatch(/not in force/);
    expect(t?.definition).toMatch(/proposed/);
  });
});

describe('references added for the toolkit', () => {
  const expected: Record<string, string> = {
    north2006: 'dannorth.net',
    scrumguide2020: 'scrumguides.org',
    'agilebusiness-moscow': 'www.agilebusiness.org',
  };
  for (const [id, host] of Object.entries(expected)) {
    it(`${id} exists, is verified, open access and on ${host}`, () => {
      const found = loadReferences().find((r) => r.id === id);
      expect(found, `missing reference ${id}`).toBeDefined();
      expect(found?.verified).toBe(true);
      expect(found?.openAccess).toBe(true);
      expect(new URL(found!.url).host).toBe(host);
    });
  }
});

// ---------- Interview ----------

// Claims a new graduate cannot make truthfully: job history, employers, invented results.
const EXPERIENCE_CLAIMS: RegExp[] = [
  /years? of experience/i,
  /\bat my (?:last|previous|current|old) (?:job|company|employer|role|workplace)\b/i,
  /\bin my (?:last|previous|current) (?:job|role|position)\b/i,
  /\bmy (?:manager|boss|team lead|employer|clients?)\b/i,
  /\bI (?:have )?worked (?:at|for|as)\b/i,
  /\bI (?:led|managed|delivered|launched|increased|reduced|saved)\b/i,
  /\bour (?:clients?|customers|stakeholders|product owner|developers)\b/i,
  /\d+\s*(?:%|percent|years?|months?|projects?|clients?|teams?)/i,
];

describe('interview questions', () => {
  it('has 8 to 10 questions with kebab-case ids', () => {
    const qs = interview();
    expect(qs.length).toBeGreaterThanOrEqual(8);
    expect(qs.length).toBeLessThanOrEqual(10);
    for (const q of qs) expect(q.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it('each question is one question ending in a question mark', () => {
    for (const q of interview()) {
      expect(q.question, q.id).toMatch(/\?$/);
      expect(q.question.split('?').length - 1, q.id).toBe(1);
    }
  });

  it('covers the common user story questions', () => {
    const all = interview().map((q) => q.question).join(' ');
    for (const topic of [/good user story/i, /INVEST/, /acceptance criteria/i, /split/i, /vague/i, /traceability/i, /prioritise/i]) {
      expect(all, String(topic)).toMatch(topic);
    }
  });

  it('answers are 120 words or fewer, in 1 to 3 paragraphs', () => {
    for (const q of interview()) {
      expect(q.answer.length, q.id).toBeGreaterThanOrEqual(1);
      expect(q.answer.length, q.id).toBeLessThanOrEqual(3);
      expect(words(q.answer.join(' ')), `${q.id}: words`).toBeLessThanOrEqual(120);
    }
  });

  it('answers are in the first person', () => {
    for (const q of interview()) expect(q.answer.join(' '), q.id).toMatch(/\bI\b/);
  });

  it('answers claim no job experience, employers or invented results', () => {
    for (const q of interview()) {
      q.answer.forEach((p, i) => {
        for (const re of EXPERIENCE_CLAIMS) {
          expect(p, `${q.id}: answer[${i}] matches ${re}: "${p.match(re)?.[0]}"`).not.toMatch(re);
        }
      });
    }
  });

  it('every sourceId exists in references.json, and factual answers cite one', () => {
    const known = new Set(loadReferences().map((r) => r.id));
    const cite: Record<string, string> = {
      'good-story': 'lucassen2016',
      invest: 'wake2003',
      'acceptance-criteria': 'north2006',
      'split-story': 'wake2003',
      'vague-requirement': 'jeffries2001',
      prioritise: 'agilebusiness-moscow',
      'done-vs-criteria': 'scrumguide2020',
      'non-functional': 'w3c2023wcag22',
    };
    const byId = new Map(interview().map((q) => [q.id, q]));
    for (const q of interview()) if (q.sourceId) expect(known.has(q.sourceId), `${q.id}: ${q.sourceId}`).toBe(true);
    for (const [id, source] of Object.entries(cite)) expect(byId.get(id)?.sourceId, id).toBe(source);
  });

  it('a sample story in an answer gets zero coach findings', () => {
    for (const q of interview()) {
      for (const p of q.answer) {
        for (const story of p.match(/As an? [^.]*?, I want [^.]*?, so that [^.]*\./g) ?? []) {
          expect(checkStory(story, OPTS).map((f) => f.ruleId), `${q.id}: "${story}"`).toEqual([]);
        }
      }
    }
  });
});

// ---------- Templates ----------

describe('templates', () => {
  it('has the six templates in order', () => {
    expect(templates().map((t) => t.id)).toEqual([
      'story',
      'story-criteria',
      'given-when-then',
      'spike',
      'non-functional',
      'split-checklist',
    ]);
  });

  it('titles are short and notes are 1 or 2 sentences', () => {
    for (const t of templates()) {
      expect(t.title.length, `${t.id}: title`).toBeLessThanOrEqual(40);
      const n = sentenceCount(t.note);
      expect(n, `${t.id}: note sentences`).toBeGreaterThanOrEqual(1);
      expect(n, `${t.id}: note sentences`).toBeLessThanOrEqual(2);
      expect(words(t.note), `${t.id}: note words`).toBeLessThanOrEqual(40);
    }
  });

  it('placeholders use angle brackets, never square or curly ones (the coach reads those as notes)', () => {
    for (const t of templates()) expect(t.body, t.id).not.toMatch(/[[\]{}]/);
  });

  it('every filled example story gets zero coach findings and passes', () => {
    let checked = 0;
    for (const t of templates()) {
      for (const story of storyLines(t.body).filter((s) => !isPlaceholder(s))) {
        const findings = checkStory(story, OPTS);
        expect(findings.map((f) => f.ruleId), `${t.id}: "${story}"`).toEqual([]);
        expect(passes(findings), `${t.id}: "${story}"`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('every unfilled pattern story gets the firm placeholder finding and does not pass', () => {
    let checked = 0;
    for (const t of templates()) {
      for (const story of storyLines(t.body).filter(isPlaceholder)) {
        const findings = checkStory(story, OPTS);
        expect(findings.map((f) => f.ruleId), `${t.id}: "${story}"`).toContain('placeholder');
        expect(passes(findings), `${t.id}: "${story}"`).toBe(false);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('story templates give a fill-in pattern and a filled example', () => {
    const byId = new Map(templates().map((t) => [t.id, t]));
    for (const id of ['story', 'story-criteria', 'non-functional']) {
      const stories = storyLines(byId.get(id)?.body ?? '');
      expect(stories.some(isPlaceholder), `${id}: pattern`).toBe(true);
      expect(stories.some((s) => !isPlaceholder(s)), `${id}: example`).toBe(true);
    }
  });

  it('filled Given/When/Then lines are well formed with zero findings; pattern lines get placeholder', () => {
    const byId = new Map(templates().map((t) => [t.id, t]));
    for (const id of ['given-when-then', 'non-functional']) {
      const crit = criterionLines(byId.get(id)?.body ?? '');
      const patterns = crit.filter(isPlaceholder);
      const filled = crit.filter((c) => !isPlaceholder(c));
      expect(patterns.length, `${id}: pattern`).toBeGreaterThan(0);
      expect(filled.length, `${id}: examples`).toBeGreaterThanOrEqual(2);
      for (const c of crit) expect(c, `${id}: order`).toMatch(/^Given .+, When .+, Then .+\.$/);
      for (const c of filled) {
        expect(wellFormedCriteria(c), `${id}: "${c}"`).toBe(1);
        expect(checkCriteria(c).map((f) => f.ruleId), `${id}: "${c}"`).toEqual([]);
      }
      for (const c of patterns) {
        expect(wellFormedCriteria(c), `${id}: "${c}"`).toBe(0);
        expect(checkCriteria(c).map((f) => f.ruleId), `${id}: "${c}"`).toContain('placeholder');
      }
    }
  });

  it('the non-functional template links the story to the standard or rule behind it', () => {
    const body = templates().find((t) => t.id === 'non-functional')?.body ?? '';
    expect(body).toMatch(/^Linked to: <the standard or rule behind this story>$/m);
    expect(body).toMatch(/^Linked to: the accessibility standard the organization follows, such as WCAG 2\.2$/m);
  });

  it('the spike names a question, a time box and what done looks like', () => {
    const body = templates().find((t) => t.id === 'spike')?.body ?? '';
    expect(body).toMatch(/^Question: /m);
    expect(body).toMatch(/^Time box: /m);
    expect(body).toMatch(/^Done when: /m);
  });

  it('the split checklist asks for vertical slices and warns against horizontal splits', () => {
    const body = templates().find((t) => t.id === 'split-checklist')?.body ?? '';
    expect(body).toMatch(/every layer/);
    expect(body).toMatch(/[Hh]orizontal/);
    expect(body).toMatch(/role, a means and a reason/);
  });
});

// ---------- Copy rules ----------
// Canadian spelling accepts -ize (prioritize, organize, organization), so only other US forms are flagged.

const EM_DASH = '\u2014';
const EN_DASH = '\u2013';
const EMOJI = /\p{Extended_Pictographic}/u;
const MARKS = /\b(IIBA|BABOK|CBAP|CCBA|ECBA)\b/i;
// Real names as whole words; case-sensitive only for ordinary words like Visa (src/test/realNames.ts).
const REAL_NAMES = [...BANKS_AND_REGULATORS, 'Jira', 'Confluence', 'Trello', 'Azure DevOps'];
const ALL_CAPS = /\b[A-Z]{2,}\b/g;
const ACRONYMS = new Set(['INVEST', 'WCAG', 'ID', 'BA']);
const US_SPELLING =
  /\b(color|colors|favorite|behavior|behaviors|center|centers|checking account|paycheck|paychecks|learnt)\b/i;
const HYPE = /\b(amazing|awesome|super|seamless|game-changing|revolutionary|blazing|crush|rockstar|ninja)\b/i;

describe.each(Object.entries(files))('%s copy', (_key, data) => {
  it('has no em or en dash, emoji, certification marks, real names, hype, all-caps or US spellings', () => {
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

describe('toolkit files', () => {
  it('all three files exist', () => {
    expect(Object.keys(files).sort()).toEqual([
      '/content/glossary.json',
      '/content/interview.json',
      '/content/templates.json',
    ]);
  });
});
