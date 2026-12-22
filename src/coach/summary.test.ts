import { describe, it, expect } from 'vitest';
import { passes, summarize } from './summary';
import type { Finding, Severity } from './types';

const f = (ruleId: string, severity: Severity): Finding => ({
  ruleId,
  severity,
  criterion: `criterion ${ruleId}`,
  message: `message ${ruleId}`,
  why: 'why',
  fix: 'fix',
  example: 'example',
  sourceId: 'src',
});

describe('passes', () => {
  it('is true for an empty list', () => {
    expect(passes([])).toBe(true);
  });

  it('is true when only hints remain', () => {
    expect(passes([f('h1', 'hint'), f('h2', 'hint')])).toBe(true);
  });

  it('is false when one likely finding remains', () => {
    expect(passes([f('l1', 'likely')])).toBe(false);
  });

  it('is false when a firm finding remains', () => {
    expect(passes([f('x1', 'firm'), f('h1', 'hint')])).toBe(false);
  });

  it('is false when a hint is on the mustClear list, true when it is not', () => {
    expect(passes([f('too-big', 'hint')], ['too-big'])).toBe(false);
    expect(passes([f('atomic', 'hint')], ['too-big'])).toBe(true);
    expect(passes([], ['too-big'])).toBe(true);
  });
});

describe('summarize', () => {
  it('returns status pass and empty groups for an empty list', () => {
    expect(summarize([])).toEqual({ status: 'pass', firm: [], likely: [], hints: [] });
  });

  it('returns status pass when only hints remain', () => {
    const hint = f('h1', 'hint');
    const s = summarize([hint]);
    expect(s.status).toBe('pass');
    expect(s.hints).toEqual([hint]);
    expect(s.firm).toEqual([]);
    expect(s.likely).toEqual([]);
  });

  it('returns status fix when a likely finding remains', () => {
    const likely = f('l1', 'likely');
    const s = summarize([likely]);
    expect(s.status).toBe('fix');
    expect(s.likely).toEqual([likely]);
  });

  it('returns status fix when a firm finding remains', () => {
    const firm = f('x1', 'firm');
    expect(summarize([firm]).status).toBe('fix');
    expect(summarize([firm]).firm).toEqual([firm]);
  });

  it('splits findings into groups that keep input order', () => {
    const h1 = f('h1', 'hint');
    const l1 = f('l1', 'likely');
    const x1 = f('x1', 'firm');
    const l2 = f('l2', 'likely');
    const x2 = f('x2', 'firm');
    const h2 = f('h2', 'hint');
    const s = summarize([h1, l1, x1, l2, x2, h2]);
    expect(s.firm).toEqual([x1, x2]);
    expect(s.likely).toEqual([l1, l2]);
    expect(s.hints).toEqual([h1, h2]);
    expect(s.status).toBe('fix');
  });
});
