import { describe, it, expect, expectTypeOf } from 'vitest';
import type { z } from 'zod';
import { RuleDefSchema, type RuleDef as SchemaRuleDef } from './schema';
import type { RuleDef as CoachRuleDef } from '../coach/rules';
import type { Severity } from '../coach/types';
import { parseRules, parseReferences, loadRules, loadReferences } from './load';

const ref = {
  id: 'r1',
  apa: 'Some, A. (2020). Title.',
  url: 'https://example.com/x',
  openAccess: true,
  verified: true,
};
const rule = {
  id: 'rule-a',
  severity: 'firm',
  criterion: 'C',
  message: 'M',
  why: 'W',
  fix: 'F',
  example: 'E',
  sourceId: 'r1',
};

describe('parseRules', () => {
  it('accepts a valid rule and optional words', () => {
    const out = parseRules([{ ...rule, words: ['fast'] }], [ref]);
    expect(out[0].words).toEqual(['fast']);
  });
  it('names the rule id and field when `why` is missing', () => {
    const { why: _why, ...bad } = rule;
    expect(() => parseRules([bad], [ref])).toThrow(/rule-a/);
    expect(() => parseRules([bad], [ref])).toThrow(/why/);
  });
  it('rejects empty strings and bad severity', () => {
    expect(() => parseRules([{ ...rule, fix: '' }], [ref])).toThrow(/fix/);
    expect(() => parseRules([{ ...rule, severity: 'loud' }], [ref])).toThrow(/severity/);
  });
  it('uses the index when an entry has no id', () => {
    expect(() => parseRules([rule, { severity: 'firm' }], [ref])).toThrow(/index 1/);
  });
  it('throws naming the rule when sourceId is unknown', () => {
    expect(() => parseRules([{ ...rule, sourceId: 'nope' }], [ref])).toThrow(/rule-a.*nope/);
  });
  it('throws naming a duplicate id', () => {
    expect(() => parseRules([rule, rule], [ref])).toThrow(/duplicate.*rule-a|rule-a.*duplicate/);
  });
  it('rejects a non-array', () => {
    expect(() => parseRules({}, [ref])).toThrow(/array/);
  });
});

describe('parseReferences', () => {
  it('accepts a valid reference', () => {
    expect(parseReferences([ref])).toHaveLength(1);
  });
  it('throws naming a duplicate reference id', () => {
    expect(() => parseReferences([ref, ref])).toThrow(/r1.*duplicate/);
  });
  it('names id and field for a bad url', () => {
    expect(() => parseReferences([{ ...ref, url: 'not a url' }])).toThrow(/r1.*url/);
  });
});

describe('shipped content', () => {
  it('loads and cross-checks', () => {
    expect(loadReferences().length).toBeGreaterThan(0);
    expect(loadRules().length).toBeGreaterThan(0);
  });
});

describe('RuleDef type comes from the schema (final fix 7)', () => {
  it('rules.ts re-exports the schema type and severity is Severity', () => {
    expectTypeOf<CoachRuleDef>().toEqualTypeOf<SchemaRuleDef>();
    expectTypeOf<SchemaRuleDef>().toEqualTypeOf<z.infer<typeof RuleDefSchema>>();
    expectTypeOf<SchemaRuleDef['severity']>().toEqualTypeOf<Severity>();
    expectTypeOf(parseRules).returns.toEqualTypeOf<SchemaRuleDef[]>();
  });
});

describe('level references', () => {
  const expected: Record<string, string[]> = {
    daun2023: ['doi.org', 'pmc.ncbi.nlm.nih.gov'],
    sailer2020: ['doi.org'],
    w3c2023wcag22: ['www.w3.org'],
    'ontario-aoda': ['www.ontario.ca'],
    canada2026cdb: ['gazette.gc.ca'],
    'canada-aca': ['www.canada.ca'],
  };
  for (const [id, hosts] of Object.entries(expected)) {
    it(`${id} exists, is verified and has an expected host`, () => {
      const found = loadReferences().find((r) => r.id === id);
      expect(found, `missing reference ${id}`).toBeDefined();
      expect(found?.verified).toBe(true);
      expect(hosts).toContain(new URL(found!.url).host);
    });
  }
});
