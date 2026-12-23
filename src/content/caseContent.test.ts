import { describe, it, expect } from 'vitest';
import { loadCases, type CaseStudy } from './cases';
import { loadReferences } from './load';
import { checkStory } from '../coach/checkStory';
import { checkCriteria, wellFormedCriteria } from '../coach/checkCriteria';
import { passes } from '../coach/summary';
import { BANKS_AND_REGULATORS, findRealName } from '../test/realNames';

// Every case file, raw, so the copy checks see exactly what is on disk.
const files = import.meta.glob('/content/cases/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

const OPTS = { template: 'connextra-with-ends' } as const;

// Loaded inside each test, so a missing or broken file fails tests, not collection.
function cases(): CaseStudy[] {
  const list = loadCases();
  expect(list.length, 'no case studies loaded').toBeGreaterThan(0);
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
  return text.split(/[.!?]["”]?(?:\s+|$)/).filter((s) => s.trim() !== '').length;
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Criteria blocks as written: separated by blank lines. */
const blocks = (criteria: string) => criteria.split(/\n\s*\n/).filter((b) => b.trim() !== '');

describe('case study files', () => {
  it('has exactly the two launch cases, file name matching id', () => {
    expect(Object.keys(files).sort()).toEqual([
      '/content/cases/accessible-online-banking.json',
      '/content/cases/open-banking-consent.json',
    ]);
    expect(cases().map((c) => c.id)).toEqual(['accessible-online-banking', 'open-banking-consent']);
  });

  it('titles are short and the scenario is one plain line', () => {
    for (const c of cases()) {
      expect(c.title.length, `${c.id}: title`).toBeLessThanOrEqual(40);
      expect(c.scenario, `${c.id}: scenario`).not.toMatch(/\n/);
      expect(sentenceCount(c.scenario), `${c.id}: scenario`).toBe(1);
      expect(c.scenario.length, `${c.id}: scenario`).toBeLessThanOrEqual(100);
    }
  });

  it('every source id exists in references.json', () => {
    const known = new Set(loadReferences().map((r) => r.id));
    for (const c of cases()) {
      expect(c.sources.length, c.id).toBeGreaterThan(0);
      for (const id of c.sources) expect(known.has(id), `${c.id}: ${id}`).toBe(true);
    }
  });

  it('each case cites exactly the sources it uses', () => {
    const byId = new Map(cases().map((c) => [c.id, c]));
    expect(byId.get('open-banking-consent')?.sources).toEqual(['canada2026cdb']);
    expect(byId.get('accessible-online-banking')?.sources).toEqual(['canada-aca', 'canada2026acr', 'w3c2023wcag22']);
  });
});

describe('brief', () => {
  it('has 2 or 3 short paragraphs and the first says the bank is fictional', () => {
    for (const c of cases()) {
      expect(c.brief.length, c.id).toBeGreaterThanOrEqual(2);
      expect(c.brief.length, c.id).toBeLessThanOrEqual(3);
      expect(c.brief[0], `${c.id}: brief[0]`).toMatch(/\bfictional\b/i);
      c.brief.forEach((p, i) => expect(words(p), `${c.id}: brief[${i}]`).toBeLessThanOrEqual(70));
    }
  });

  it('open banking keeps the law claims restrained: Act not in force, rules proposed, no charge to withdraw', () => {
    const c = cases().find((x) => x.id === 'open-banking-consent');
    expect(c).toBeDefined();
    const text = c?.brief.join(' ') ?? '';
    expect(text).toMatch(/not in force/);
    expect(text).toMatch(/proposed/);
    expect(text).toMatch(/without (?:a charge|being charged)/);
  });

  it('accessibility never says the Accessible Canada Act requires WCAG, and ties the AODA to WCAG 2.0', () => {
    for (const { path, value } of strings(files['/content/cases/accessible-online-banking.json'])) {
      for (const sentence of value.split(/(?<=[.!?])\s+/)) {
        if (/Accessible Canada Act/.test(sentence)) {
          expect(sentence, `${path}: ACA and WCAG in one sentence`).not.toMatch(/WCAG/);
        }
        if (/AODA/.test(sentence)) expect(sentence, `${path}: AODA without WCAG 2.0`).toMatch(/WCAG 2\.0/);
      }
    }
  });
});

describe('stakeholders', () => {
  it('3 per case: single first names, unique, with a customer among them', () => {
    for (const c of cases()) {
      expect(c.stakeholders, c.id).toHaveLength(3);
      for (const s of c.stakeholders) expect(s.name, `${c.id}: name`).toMatch(/^[A-Z][a-z]+$/);
      expect(new Set(c.stakeholders.map((s) => s.name)).size, c.id).toBe(3);
      expect(c.stakeholders.some((s) => /customer/i.test(s.role)), `${c.id}: customer`).toBe(true);
    }
  });

  it('roles: a customer, a product owner, and a compliance lead (open banking) or accessibility lead (accessibility)', () => {
    const lead: Record<string, string> = {
      'open-banking-consent': 'Compliance lead',
      'accessible-online-banking': 'Accessibility lead',
    };
    for (const c of cases()) {
      expect(c.stakeholders.map((s) => s.role).sort(), c.id).toEqual(['Customer', lead[c.id], 'Product owner'].sort());
    }
  });

  it('quotes are 35 words or fewer', () => {
    for (const c of cases()) {
      for (const s of c.stakeholders) expect(words(s.quote), `${c.id}: ${s.name}`).toBeLessThanOrEqual(35);
    }
  });

  it('names are not reused across the two cases', () => {
    const names = cases().flatMap((c) => c.stakeholders.map((s) => s.name));
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('task and model answer', () => {
  it('the prompt asks for task.count stories', () => {
    for (const c of cases()) {
      expect([2, 3], `${c.id}: task.count`).toContain(c.task.count);
      expect(c.task.prompt, c.id).toContain(`${c.task.count} user stories`);
      expect(c.model, c.id).toHaveLength(c.task.count);
    }
  });

  it('each model story gets zero coach findings and passes', () => {
    for (const c of cases()) {
      c.model.forEach((m, i) => {
        const findings = checkStory(m.story, OPTS);
        expect(findings.map((f) => f.ruleId), `${c.id}: model[${i}].story`).toEqual([]);
        expect(passes(findings), `${c.id}: model[${i}].story`).toBe(true);
      });
    }
  });

  it('each model answer has 2 or 3 criteria, every one well formed, with zero coach findings', () => {
    for (const c of cases()) {
      c.model.forEach((m, i) => {
        const n = blocks(m.criteria).length;
        expect(n, `${c.id}: model[${i}].criteria count`).toBeGreaterThanOrEqual(2);
        expect(n, `${c.id}: model[${i}].criteria count`).toBeLessThanOrEqual(3);
        expect(wellFormedCriteria(m.criteria), `${c.id}: model[${i}].criteria well formed`).toBe(n);
        expect(checkCriteria(m.criteria).map((f) => f.ruleId), `${c.id}: model[${i}].criteria`).toEqual([]);
        for (const b of blocks(m.criteria)) {
          expect(b.trim(), `${c.id}: model[${i}] criterion order`).toMatch(/^Given .+, When .+, Then .+\.$/);
        }
      });
    }
  });

  it('only open banking has a compare note, and it is the dependency sentence', () => {
    const byId = Object.fromEntries(cases().map((c) => [c.id, c]));
    expect(byId['open-banking-consent'].compareNote).toBe('Story 3 depends on story 2, so it would be planned after it.');
    expect(byId['accessible-online-banking'].compareNote).toBeUndefined();
  });

  it('model stories in a case are different from each other', () => {
    for (const c of cases()) {
      const stories = c.model.map((m) => m.story.toLowerCase());
      expect(new Set(stories).size, c.id).toBe(stories.length);
    }
  });

  it('each why is 1 or 2 sentences and names a stakeholder', () => {
    for (const c of cases()) {
      const names = c.stakeholders.map((s) => s.name);
      c.model.forEach((m, i) => {
        const n = sentenceCount(m.why);
        expect(n, `${c.id}: model[${i}].why sentences`).toBeGreaterThanOrEqual(1);
        expect(n, `${c.id}: model[${i}].why sentences`).toBeLessThanOrEqual(2);
        expect(names.some((name) => m.why.includes(name)), `${c.id}: model[${i}].why names nobody`).toBe(true);
      });
    }
  });

  it('every stakeholder is answered by at least one why', () => {
    for (const c of cases()) {
      for (const s of c.stakeholders) {
        expect(c.model.some((m) => m.why.includes(s.name)), `${c.id}: ${s.name} not answered`).toBe(true);
      }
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
const ACRONYMS = new Set(['WCAG', 'AA', 'AODA', 'CSS']);
const US_SPELLING = /\b(color|colors|favorite|behavior|center|checking account|paycheck|paychecks)\b/i;
const HYPE = /\b(amazing|awesome|super|seamless|game-changing|revolutionary|blazing)\b/i;
// Fees, limits and timings the sources do not give: no dollar amounts or day/hour/minute periods.
const FEES_LIMITS_TIMINGS = /\$\d|\b\d+\s*(days?|hours?|minutes?|business days)\b/i;

describe.each(Object.entries(files))('%s copy', (_key, data) => {
  it('has no em or en dash, emoji, certification marks, real bank names, hype, all-caps, US spellings, fees, limits or timings', () => {
    for (const { path, value } of strings(data)) {
      expect(value.includes(EM_DASH), `${path}: em dash`).toBe(false);
      expect(value.includes(EN_DASH), `${path}: en dash`).toBe(false);
      expect(EMOJI.test(value), `${path}: emoji`).toBe(false);
      expect(MARKS.test(value), `${path}: certification mark`).toBe(false);
      expect(findRealName(value, REAL_NAMES), `${path}: real name`).toBeNull();
      expect(US_SPELLING.test(value), `${path}: US spelling "${value.match(US_SPELLING)?.[0]}"`).toBe(false);
      expect(HYPE.test(value), `${path}: hype "${value.match(HYPE)?.[0]}"`).toBe(false);
      expect(FEES_LIMITS_TIMINGS.test(value), `${path}: fee, limit or timing "${value.match(FEES_LIMITS_TIMINGS)?.[0]}"`).toBe(false);
      const caps = (value.match(ALL_CAPS) ?? []).filter((w) => !ACRONYMS.has(w));
      expect(caps, `${path}: all-caps`).toEqual([]);
    }
  });
});
