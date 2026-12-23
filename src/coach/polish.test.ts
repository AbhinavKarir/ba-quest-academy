import { describe, expect, it } from 'vitest';
import { checkStory } from './checkStory';
import { getRule, RULES } from './rules';

const OPTS = { template: 'connextra-with-ends' } as const;
const found = (t: string) => checkStory(t, OPTS);
const ids = (t: string) => found(t).map((f) => f.ruleId);
const REST = 'to check my balance, so that I do not overspend.';

describe('typing slips', () => {
  it.each([
    [`As a customer, I want to check my balance, sothat I do not overspend.`, 'sothat', 'so that'],
    [`As a customer, I want to check my balance, so taht I do not overspend.`, 'so taht', 'so that'],
    [`As a customer, I want to check my balance so, that I do not overspend.`, 'so, that', 'so that'],
    [`As a customer, I wnat ${REST}`, 'I wnat', 'I want'],
    [`As a customer, Iwant ${REST}`, 'Iwant', 'I want'],
    [`As a customer, I want too check my balance, so that I do not overspend.`, 'I want too', 'I want to'],
    [`As customer, I want ${REST}`, 'As customer', 'As a customer'],
    [`As Customer, I want ${REST}`, 'As Customer', 'As a Customer'],
    [`As employee, I'd like ${REST}`, 'As employee', 'As an employee'],
    [`as small business owner i want ${REST}`, 'As small business owner', 'As a small business owner'],
  ])('%s', (story, typed, meant) => {
    const f = found(story);
    expect(f.map((x) => x.ruleId)).toEqual(['slip']);
    expect(f[0].severity).toBe('likely');
    expect(f[0].message).toBe(`Did you mean \u201C${meant}\u201D? It says \u201C${typed}\u201D.`);
    expect(f[0].fix).toBe(`Change \u201C${typed}\u201D to \u201C${meant}\u201D.`);
  });
  it('a space on the wrong side of a comma is not worth a card', () => {
    expect(found('As a customer ,I want to check my balance ,so that I do not overspend.')).toEqual([]);
  });
  it('still names the real problem behind a slip', () => {
    expect(ids('As customer, I want to check my balance.')).toEqual(['slip', 'so-that']);
  });
  it('leaves correct words alone', () => {
    expect(ids('As a manager, I want too many alerts to stop, so that I can focus on one.')).not.toContain('slip');
    expect(ids('As our treasurer, I want to pay a bill, so that we avoid a fee.')).not.toContain('slip');
    expect(ids('As a customer, I want to move $10,000 at once, so that I pay one fee.')).toEqual([]);
  });
});

describe('a name instead of a role', () => {
  it('asks for the role, and does not also call it a slip or a template problem', () => {
    const f = found(`As Priya, I want ${REST}`);
    expect(f.map((x) => x.ruleId)).toEqual(['name-as-role']);
    expect(f[0].message).toBe('\u201CPriya\u201D is a name. What is their role here?');
  });
  it('a story typed in capitals is not a name', () => {
    expect(ids('AS CUSTOMER, I WANT TO CHECK MY BALANCE, SO THAT I DO NOT OVERSPEND.')).toEqual(['slip']);
  });
});

describe('role', () => {
  it.each(['user', 'person', 'developer', 'system', 'product owner', 'database'])('"%s" gets a question, not a block', (role) => {
    const f = found(`As a ${role}, I want ${REST}`).filter((x) => x.ruleId === 'role');
    expect(f).toHaveLength(1);
    expect(f[0].severity).toBe('hint');
    expect(`${f[0].message} ${f[0].fix}`).not.toMatch(/[{}]/);
  });
  it.each(['wheelchair user', 'new user of the app', 'system administrator', 'customer', 'property developer'])('"%s" is specific enough', (role) => {
    expect(ids(`As a ${role}, I want ${REST}`)).toEqual([]);
  });
});

describe('weak and repeated reasons', () => {
  const base = 'As a nurse, I want to record a dose';
  it.each(['yes', 'it is good', "it's better", 'I am happy', 'my life is nicer', 'visits are smooth', 'my working day is much easier'])(
    '"so that %s" is questioned once',
    (ends) => {
      expect(ids(`${base}, so that ${ends}.`).filter((i) => i === 'weak-reason')).toHaveLength(1);
    },
  );
  it.each(['the next nurse does not repeat it', 'I am paid on time', 'my card is safe at night', 'it is ready when the doctor arrives', 'fraud stops'])(
    '"so that %s" is a reason',
    (ends) => {
      expect(ids(`${base}, so that ${ends}.`)).toEqual([]);
    },
  );
  it.each([
    'As a shopper, I want to view my orders, so that I can see my orders.',
    'As a driver, I want to pay for parking, so that I can make a payment for my parking.',
    'As a customer, I want to check my balance, so that I know my balance.',
  ])('%s', (story) => {
    expect(ids(story)).toEqual(['circular-reason']);
  });
  it('knowing something new is still a reason', () => {
    expect(ids('As a customer, I want to check my balance, so that I know how much I can spend today.')).toEqual([]);
  });
});

describe('a second request after the reason', () => {
  it('is flagged, with the words that start it', () => {
    const f = found('As a customer, I want to see my balance, so that I do not overspend, and I want alerts.');
    expect(f.map((x) => x.ruleId)).toEqual(['atomic']);
    expect(f[0].message).toContain('\u201Cand I want\u201D');
  });
  it('an "and" inside the reason is fine', () => {
    expect(ids('As a customer, I want to see my balance, so that I can plan and I do not overspend.')).toEqual([]);
  });
});

describe('more vague and solution words', () => {
  it.each(['seamless', 'better', 'efficiently', 'modern'])('vague: %s', (w) => {
    expect(ids(`As a rider, I want to plan my ${w} trip, so that I arrive on time.`)).toEqual(['unambiguous']);
  });
  it.each(['open a tab for my classes', 'ask a chatbot about my bill', 'open a dashboard of my sales', 'scan a QR code at the door'])('solution: %s', (w) => {
    expect(ids(`As a teacher, I want to ${w}, so that I save a trip to the office.`)).toEqual(['problem-oriented']);
  });
  it('an existing dashboard is a place, not a solution', () => {
    expect(ids('As a customer, I want to reorder the tiles on my dashboard, so that I find my savings first.')).toEqual([]);
  });
});

describe('other ways to say it', () => {
  it.each(['in order to avoid a fee', 'because I travel a lot', ', because I travel a lot'])('"%s" is a reason in other words', (tail) => {
    const f = found(`As a customer, I want to pause my plan ${tail}.`.replace(' ,', ','));
    expect(f.map((x) => x.ruleId)).toEqual(['so-that-wording']);
    expect(f[0].fix).toBe('Start the reason with \u2018so that\u2019.');
  });
  it('"because" inside a proper reason changes nothing', () => {
    expect(ids('As a customer, I want to pause my plan, so that I save money because I travel.')).toEqual([]);
  });
  it.each(['my team to log their hours each day', 'the school to tell me about closures', 'a quiet place to study'])('"I want %s" has an action', (body) => {
    expect(ids(`As a manager, I want ${body}, so that nothing is missed.`)).toEqual([]);
  });
  it('a bare thing still has none', () => {
    expect(ids('As a teller, I want a daily cash report, so that I balance the drawer.')).toEqual(['full-sentence']);
    expect(ids('As a teller, I want access to reports, so that I balance the drawer.')).toEqual(['full-sentence']);
  });
  it('a comma can join two actions when the second verb is also a noun', () => {
    expect(ids('As a patient, I want to book a visit, message my doctor, so that I get care sooner.')).toEqual(['atomic']);
  });
});

describe('card titles', () => {
  it('use everyday words', () => {
    for (const r of RULES) expect(r.criterion, r.id).not.toMatch(/uniform|atomic|minimal|unambiguous|well-formed|oriented/i);
    expect(getRule('atomic').criterion).toBe('One request at a time');
  });
});

describe('speed', () => {
  it('long input stays fast', () => {
    for (const run of ['a '.repeat(8000), 'and i want '.repeat(1500), 'As a '.repeat(3000), 'so '.repeat(6000), ' ,'.repeat(6000), "it's ".repeat(3000)]) {
      const long = `As ${run} I want to pay, so that ${run}`;
      checkStory(long, OPTS);
      const s = performance.now();
      checkStory(long, OPTS);
      expect(performance.now() - s, run.slice(0, 12)).toBeLessThan(50);
    }
  });
});
