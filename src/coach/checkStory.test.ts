import { describe, it, expect } from 'vitest';
import { checkStory } from './checkStory';
import { RULES } from './rules';
import references from '../../content/references.json';

const GOOD = 'As a customer, I want to set a low-balance alert, so that I avoid overdraft fees.';
const ids = (t: string, o?: Parameters<typeof checkStory>[1]) => checkStory(t, o).map((f) => f.ruleId);

describe('checkStory structural rules', () => {
  it('empty input gives exactly one firm "empty" finding', () => {
    for (const t of ['', '   \n\t ']) {
      const f = checkStory(t);
      expect(f).toHaveLength(1);
      expect(f[0].ruleId).toBe('empty');
      expect(f[0].severity).toBe('firm');
      expect(f[0].message).toBe('Write a story to get feedback');
    }
  });

  it('non-template text gives a "well-formed" hint', () => {
    const f = checkStory('Customers should get alerts about their balance sometimes.');
    const w = f.find((x) => x.ruleId === 'well-formed');
    expect(w?.severity).toBe('hint');
  });

  it('missing "so that" gives a firm "so-that"', () => {
    const f = checkStory('As a customer, I want to set a low-balance alert.');
    expect(f.find((x) => x.ruleId === 'so-that')?.severity).toBe('firm');
    expect(ids('As a customer, I want to set a low-balance alert.')).not.toContain('well-formed');
  });

  it('connextra-with-ends and no ends gives firm "so-that" instead of "uniform"; no template option gives none', () => {
    // Final fix 3: one card per defect, so the missing reason is reported once, as so-that.
    const t = 'As a customer, I want to set a low-balance alert.';
    expect(checkStory(t, { template: 'connextra-with-ends' }).find((x) => x.ruleId === 'so-that')?.severity).toBe('firm');
    expect(ids(t, { template: 'connextra-with-ends' })).not.toContain('uniform');
    expect(ids(t)).not.toContain('uniform');
    expect(ids(GOOD, { template: 'connextra-with-ends' })).not.toContain('uniform');
  });

  it('connextra template alone does not require ends', () => {
    expect(ids('As a customer, I want to set a low-balance alert.', { template: 'connextra' })).not.toContain('uniform');
  });

  it('uniform fires when the story does not follow the template at all', () => {
    expect(ids('Alerts would be nice.', { template: 'connextra' })).toContain('uniform');
  });

  it('duplicate of a backlog item (case/space-insensitive) gives firm "unique"', () => {
    const f = checkStory(GOOD.toUpperCase().replace(/ /g, '   '), { backlog: [GOOD] });
    expect(f.find((x) => x.ruleId === 'unique')?.severity).toBe('firm');
    expect(ids(GOOD, { backlog: ['As a teller, I want to x, so that y.'] })).not.toContain('unique');
  });

  it('short story or no verb in means gives a "full-sentence" hint', () => {
    expect(ids('I want to pay')).toContain('full-sentence');
    const noVerb = checkStory('As a teller, I need a daily cash report so that I balance the drawer quickly.');
    expect(noVerb.find((x) => x.ruleId === 'full-sentence')?.severity).toBe('hint');
  });

  it('full-sentence checks only the means, not the ends clause', () => {
    const f = checkStory('As a teller, I want a daily cash report, so that I can balance the drawer');
    expect(f.find((x) => x.ruleId === 'full-sentence')?.severity).toBe('hint');
  });

  it('every story rule example passes the coach with zero findings', () => {
    for (const r of RULES.filter((x) => !x.id.startsWith('ac-'))) expect(checkStory(r.example), r.id).toEqual([]);
  });

  it('a good story has zero findings', () => {
    expect(checkStory(GOOD)).toEqual([]);
  });

  it('findings carry all teaching fields', () => {
    for (const f of checkStory('As a customer, I want to set a low-balance alert.')) {
      for (const k of ['criterion', 'message', 'why', 'fix', 'example', 'sourceId'] as const) {
        expect(f[k].length).toBeGreaterThan(0);
      }
    }
  });

  it('every rule sourceId exists in references.json', () => {
    const refIds = new Set(references.map((r) => r.id));
    for (const r of RULES) expect(refIds.has(r.sourceId)).toBe(true);
  });

  it('is fast on very long input', () => {
    const long = 'As a customer, I want ' + 'to do things '.repeat(2000);
    const s = performance.now();
    checkStory(long);
    expect(performance.now() - s).toBeLessThan(50);
  });
});

describe('checkStory: reason clause handling (final fix 1)', () => {
  const WOULD_LIKE = 'As a customer, I would like to transfer money between my accounts, so that I can cover a bill.';
  const REASON_FIRST = 'As a customer, so that I can save, I want to set a savings goal.';

  it('"I would like to ..., so that I can ..." has zero findings', () => {
    expect(checkStory(WOULD_LIKE)).toEqual([]);
    expect(checkStory(WOULD_LIKE, { template: 'connextra-with-ends' })).toEqual([]);
  });

  it('"I would like" without an action word gets the full-sentence hint, like "I want"', () => {
    expect(ids('As a teller, I would like a daily cash report, so that I balance the drawer.')).toContain('full-sentence');
  });

  it('reason before means never gets a firm "missing so that"', () => {
    const plain = checkStory(REASON_FIRST);
    expect(plain.map((f) => f.ruleId)).not.toContain('so-that');
    expect(plain.map((f) => f.ruleId)).toEqual(['well-formed']);
    const tmpl = checkStory(REASON_FIRST, { template: 'connextra-with-ends' });
    expect(tmpl.map((f) => f.ruleId)).not.toContain('so-that');
    expect(tmpl.every((f) => f.ruleId === 'well-formed' || f.ruleId === 'uniform')).toBe(true);
  });
});

describe('checkStory: "so I can" wording (final fix 2)', () => {
  const SO_I_CAN = 'As a customer, I want to transfer funds to my savings account so I can save for a trip.';
  it('gives one likely so-that-wording finding, not a firm so-that', () => {
    for (const o of [undefined, { template: 'connextra-with-ends' as const }]) {
      const f = checkStory(SO_I_CAN, o);
      expect(f.map((x) => x.ruleId)).toEqual(['so-that-wording']);
      expect(f[0].severity).toBe('likely');
      expect(f[0].message).toBe('Write \u2018so that\u2019 to keep the standard shape.');
    }
  });
  it('so-that-wording rule cites lucassen2016refsq', () => {
    expect(RULES.find((r) => r.id === 'so-that-wording')?.sourceId).toBe('lucassen2016refsq');
  });
  it('reason first with "so I can" is not read as the means', () => {
    expect(ids('As a customer, so I can save, I want to set a savings goal.')).toEqual(['well-formed']);
  });
});

describe('checkStory: one card per defect (final fix 3)', () => {
  it('missing reason under connextra-with-ends gives so-that only, no uniform', () => {
    expect(ids('As a customer, I want to set a low-balance alert.', { template: 'connextra-with-ends' })).toEqual(['so-that']);
  });
  it('non-template story with a template option gives firm uniform and no well-formed', () => {
    for (const template of ['connextra', 'connextra-with-ends'] as const) {
      const f = checkStory('Customers should get alerts about their balance sometimes.', { template });
      expect(f.map((x) => x.ruleId), template).toEqual(['uniform']);
      expect(f[0].severity).toBe('firm');
    }
  });
  it('without a template option, non-template text still gets the well-formed hint', () => {
    expect(ids('Customers should get alerts about their balance sometimes.')).toEqual(['well-formed']);
  });
  it('uniform message does not mention a backlog', () => {
    const r = RULES.find((x) => x.id === 'uniform');
    expect(r?.message).not.toMatch(/backlog/i);
    expect(r?.message).toMatch(/template this exercise uses/);
  });
});

describe('rules copy (final fix 8)', () => {
  it('so-that "why" does not repeat itself', () => {
    const why = RULES.find((x) => x.id === 'so-that')?.why ?? '';
    expect(why.match(/judge/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });
});

describe('stub reasons count as missing', () => {
  const OPTS = { template: 'connextra-with-ends' } as const;
  const base = 'As a business owner, I want to see my account balance';
  it.each([
    `${base}, so that I`,
    `${base}, so that I can`,
    `${base}, so that we`,
    `${base}, so that I can.`,
    `${base} so I can`,
    `${base}, so that you will not`,
  ])('"%s" gives a firm so-that', (t) => {
    const f = checkStory(t, OPTS);
    expect(f.find((x) => x.ruleId === 'so-that')?.severity).toBe('firm');
  });
  it.each([`${base}, so that fraud stops.`, `${base}, so that I can pay my supplier.`, `${base}, so I can pay my supplier.`])(
    '"%s" keeps its reason (no so-that)',
    (t) => {
      expect(ids(t, OPTS)).not.toContain('so-that');
    },
  );
  it('a real two-word reason passes with no findings', () => {
    expect(checkStory(`${base}, so that fraud stops.`, OPTS)).toEqual([]);
  });
});

describe('placeholder', () => {
  const OPTS = { template: 'connextra-with-ends' } as const;
  it('an unfilled template pattern gets a firm placeholder finding naming the first placeholder, and does not pass', () => {
    const f = checkStory('As a <role>, I want to <action>, so that <benefit>.', OPTS);
    const p = f.find((x) => x.ruleId === 'placeholder');
    expect(p?.severity).toBe('firm');
    expect(p?.message).toBe('Replace <role> with your own words.');
    expect(f.some((x) => x.severity === 'firm')).toBe(true);
  });
  it("the card's short line (fix) names the gap too (parked item 7)", () => {
    const p = checkStory('As a student, I want to <action>, so that I can plan my rent.', OPTS).find((x) => x.ruleId === 'placeholder');
    expect(p?.fix).toBe('Replace <action> with your own words, then check for any other part in angle brackets.');
    expect(p?.fix).not.toContain('{word}');
  });
  it('names whichever placeholder comes first, even when only one part is left', () => {
    const f = checkStory('As a student, I want to <action>, so that I can plan my rent.', OPTS);
    expect(f.find((x) => x.ruleId === 'placeholder')?.message).toBe('Replace <action> with your own words.');
  });
  it('stories without angle-bracket tokens are unaffected', () => {
    expect(ids(GOOD, OPTS)).toEqual([]);
    expect(ids('As a customer, I want to see balances of 5 < 10 accounts, so that I can compare them.', OPTS)).not.toContain('placeholder');
    expect(ids('As a customer, I want to get an alert when my balance is > 100, so that I can plan.', OPTS)).not.toContain('placeholder');
    expect(ids('As a customer, I want to see my balance, so that I <3 my bank.', OPTS)).not.toContain('placeholder');
  });
});
