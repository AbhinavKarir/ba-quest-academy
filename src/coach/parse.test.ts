import { checkStory } from './checkStory';
import { describe, it, expect } from 'vitest';
import { parseStory } from './parse';
import { normalize } from './normalize';

describe('parseStory', () => {
  it('parses the Connextra template', () => {
    const p = parseStory('As a customer, I want to set a low-balance alert, so that I avoid overdraft fees.');
    expect(p.role).toBe('customer');
    expect(p.means).toBe('set a low-balance alert');
    expect(p.ends).toBe('I avoid overdraft fees');
    expect(p.templateMatched).toBe(true);
  });

  it('accepts "As an" and "I can"', () => {
    const p = parseStory('As an analyst, I can export reports, so that I save time.');
    expect(p.role).toBe('analyst');
    expect(p.means).toBe('export reports');
    expect(p.templateMatched).toBe(true);
  });

  it('accepts "I need"', () => {
    expect(parseStory('As a teller, I need a daily cash report so that I balance the drawer').means).toBe('a daily cash report');
  });

  it('accepts lowercase and no commas', () => {
    const p = parseStory('as an analyst i want to export reports so that i save time');
    expect(p.role).toBe('analyst');
    expect(p.means).toBe('export reports');
    expect(p.ends).toBe('i save time');
    expect(p.templateMatched).toBe(true);
  });

  it('normalizes curly quotes and long dashes', () => {
    const curly = parseStory('As a customer, I want to view my \u2019savings\u2019 \u2014 monthly, so that I plan \u2013 ahead.');
    const ascii = parseStory("As a customer, I want to view my 'savings' - monthly, so that I plan - ahead.");
    expect({ ...curly, raw: '' }).toEqual({ ...ascii, raw: '' });
    expect(curly.raw).toContain('\u2019');
    expect(normalize('\u201Chi\u201D \u2014 it\u2019s\u2013ok')).toBe('"hi" - it\'s-ok');
  });

  it('collapses whitespace', () => {
    expect(normalize('  a \n\t b   c ')).toBe('a b c');
  });

  it('returns nulls for non-template text', () => {
    const p = parseStory('Login page with button');
    expect(p.role).toBeNull();
    expect(p.means).toBeNull();
    expect(p.ends).toBeNull();
    expect(p.templateMatched).toBe(false);
  });

  it('handles story without a so-that clause', () => {
    const p = parseStory('As a customer, I want to log in.');
    expect(p.role).toBe('customer');
    expect(p.means).toBe('log in');
    expect(p.ends).toBeNull();
    expect(p.templateMatched).toBe(true);
  });

  it('handles empty and whitespace input', () => {
    for (const t of ['', '   \n\t ']) {
      const p = parseStory(t);
      expect(p).toEqual({ raw: t, role: null, means: null, ends: null, endsKind: null, templateMatched: false, meansAction: false });
    }
  });

  it('stays fast on very long input', () => {
    const t = 'As a ' + 'x '.repeat(6000) + 'I want ' + 'y '.repeat(6000);
    parseStory('warm up');
    const s = performance.now();
    const p = parseStory(t);
    expect(performance.now() - s).toBeLessThan(50);
    expect(p.templateMatched).toBe(true);
  });

  it('stays fast on long punctuation runs', () => {
    const t = 'As a a, I want ' + '.'.repeat(10000) + 'x';
    parseStory('warm up');
    const s = performance.now();
    const p = parseStory(t);
    expect(performance.now() - s).toBeLessThan(50);
    expect(p.templateMatched).toBe(true);
  });

  it('recognizes a bare trailing "so that" while typing', () => {
    const p = parseStory('As a customer, I want to log in, so that');
    expect(p.means).toBe('log in');
    expect(p.ends).toBeNull();
    expect(p.templateMatched).toBe(true);
  });
});

describe('parseStory: means opener only before the reason (final fix 1)', () => {
  it('accepts "I would like to" and does not look for "I can" inside the reason', () => {
    const p = parseStory('As a customer, I would like to transfer money between my accounts, so that I can cover a bill.');
    expect(p.role).toBe('customer');
    expect(p.means).toBe('transfer money between my accounts');
    expect(p.ends).toBe('I can cover a bill');
    expect(p.templateMatched).toBe(true);
  });

  it('accepts "I would like" without "to"', () => {
    const p = parseStory('As a teller, I would like a daily cash report, so that I balance the drawer.');
    expect(p.role).toBe('teller');
    expect(p.means).toBe('a daily cash report');
    expect(p.templateMatched).toBe(true);
  });

  it('does not take a role that contains "so that" (reason before means)', () => {
    const p = parseStory('As a customer, so that I can save, I want to set a savings goal.');
    expect(p.role).toBeNull();
    expect(p.templateMatched).toBe(false);
  });
});

describe('parseStory: "so I can" reason (final fix 2)', () => {
  it('reads "so I can ..." as the reason and marks its wording', () => {
    const p = parseStory('As a customer, I want to transfer funds to my savings account so I can save for a trip.');
    expect(p.role).toBe('customer');
    expect(p.means).toBe('transfer funds to my savings account');
    expect(p.ends).toBe('I can save for a trip');
    expect(p.endsKind).toBe('so');
    expect(p.templateMatched).toBe(true);
  });
  it('also reads "so we", "so my" and "so our"', () => {
    for (const w of ['we', 'my', 'our']) {
      const p = parseStory(`As a customer, I want to view my bill, so ${w} budget works out.`);
      expect(p.endsKind, w).toBe('so');
      expect(p.ends, w).toBe(`${w} budget works out`);
    }
  });
  it('"so that" stories have endsKind so-that, none have null', () => {
    expect(parseStory('As a customer, I want to log in, so that I see my bill.').endsKind).toBe('so-that');
    expect(parseStory('As a customer, I want to log in.').endsKind).toBeNull();
  });
});

describe('stub reasons', () => {
  it('a reason made only of pronouns and helper verbs is treated as missing', () => {
    for (const t of ['As a client, I want x, so that I', 'As a client, I want x, so that I can', 'As a client, I want x, so that We', 'As a client, I want x so I can']) {
      const p = parseStory(t);
      expect(p.ends, t).toBeNull();
      expect(p.endsKind, t).toBeNull();
      expect(p.templateMatched, t).toBe(true);
    }
  });
  it('keeps a short real reason', () => {
    expect(parseStory('As a client, I want x, so that fraud stops').ends).toBe('fraud stops');
  });
});

describe('ordinary openings', () => {
  const REST = 'to dispute a charge, so that I get my money back.';
  it.each([
    `As a cardholder, I'd like ${REST}`,
    `As a cardholder, I\u2019d like ${REST}`,
    `As a cardholder, I wish ${REST}`,
    `As a cardholder, I'd love ${REST}`,
    `As the owner of a small shop, I want ${REST}`,
    `User story: As a cardholder, I want ${REST}`,
    `Story 2 - As a cardholder, I want ${REST}`,
    `- As a cardholder, I want ${REST}`,
    `1. As a cardholder, I want ${REST}`,
    `"As a cardholder, I want ${REST}"`,
    `\u201CAs a cardholder, I want ${REST}\u201D`,
  ])('%s', (text) => {
    expect(parseStory(text)).toMatchObject({ templateMatched: true, means: 'dispute a charge', ends: 'I get my money back', meansAction: true });
    expect(checkStory(text, { template: 'connextra-with-ends' })).toEqual([]);
  });
  it('still needs a role and a want', () => {
    expect(parseStory('User story: I want to pay.').templateMatched).toBe(false);
    expect(parseStory('As the owner, pay a bill.').templateMatched).toBe(false);
  });
});
