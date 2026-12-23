import { describe, expect, it } from 'vitest';
import { checkCriteria, onlyNormalCase, wellFormedCriteria } from './checkCriteria';
import { getRule, RULES } from './rules';

const GOOD =
  'Given my card is active\nWhen a purchase over $500 is made abroad\nThen I receive a fraud alert text within 1 minute';
const ids = (t: string) => checkCriteria(t).map((f) => f.ruleId);

describe('checkCriteria', () => {
  it('valid Given/When/Then has no findings', () => {
    expect(checkCriteria(GOOD)).toEqual([]);
  });
  it('accepts a one-line criterion and casual casing', () => {
    expect(checkCriteria('Given my card is active, When a purchase over $500 is made abroad, Then I receive a fraud alert text within 1 minute.')).toEqual([]);
    expect(checkCriteria('given my card is active\nwhen i lock it\nthen purchases are declined')).toEqual([]);
  });
  it('accepts And/But continuation lines', () => {
    const t = 'Given I am logged in\nAnd my card is active\nWhen I lock the card\nThen purchases are declined';
    expect(checkCriteria(t)).toEqual([]);
  });
  it('handles curly quotes, CRLF and extra spaces', () => {
    expect(checkCriteria('Given   my card is active\r\nWhen I tap \u201CLock\u201D\r\nThen purchases are declined')).toEqual([]);
  });
  it('Then before When is ac-structure (hint)', () => {
    const f = checkCriteria('Given my card is active\nThen purchases are declined\nWhen I lock the card');
    expect(f.map((x) => x.ruleId)).toContain('ac-structure');
    expect(f.find((x) => x.ruleId === 'ac-structure')?.severity).toBe('hint');
  });
  it('missing Then, When or Given is ac-structure', () => {
    expect(ids('Given my card is active\nWhen I lock the card')).toEqual(['ac-structure']);
    expect(ids('Given my card is active\nThen purchases are declined')).toEqual(['ac-structure']);
    expect(ids('When I lock the card\nThen purchases are declined')).toEqual(['ac-structure']);
    expect(ids('Purchases are declined after locking')).toEqual(['ac-structure']);
  });
  it('two Then lines is ac-one-outcome (hint)', () => {
    const f = checkCriteria(GOOD + '\nThen my balance is unchanged');
    expect(f.map((x) => x.ruleId)).toEqual(['ac-one-outcome']);
    expect(f[0].severity).toBe('hint');
  });
  it('And after Then counts as another outcome', () => {
    expect(ids(GOOD + '\nAnd I get an email')).toEqual(['ac-one-outcome']);
  });
  it('And before Then does not count as an outcome', () => {
    expect(ids('Given my card is active\nAnd I am abroad\nWhen I pay\nAnd I enter my PIN\nThen it is approved')).toEqual([]);
  });
  it('recognises bulleted and numbered criteria', () => {
    for (const b of ['- ', '* ', '\u2022 ', '1. ', '2) ', '10. ']) {
      const t = `${b}Given my card is active\n${b}When I pay\n${b}Then it is approved\n\n${b}Given I am abroad\nWhen I pay\nThen it is approved`;
      expect(checkCriteria(t), b).toEqual([]);
    }
    expect(ids('- Given a\n- When b\n- Then c\n- Given d\n- When e')).toEqual(['ac-structure']);
  });
  it('splits criteria on blank lines and on new Given lines', () => {
    expect(checkCriteria(GOOD + '\n\n' + GOOD)).toEqual([]);
    expect(checkCriteria(GOOD + '\nGiven I am abroad\nWhen I pay\nThen it is approved')).toEqual([]);
    // second criterion broken, first fine
    expect(ids(GOOD + '\n\nGiven I am abroad\nWhen I pay')).toEqual(['ac-structure']);
  });
  it('vague words reuse the unambiguous rule and name the word', () => {
    const f = checkCriteria('Given my card is active\nWhen I pay\nThen it is processed quickly and easily');
    expect(f).toHaveLength(1);
    expect(f[0].ruleId).toBe('unambiguous');
    expect(f[0].severity).toBe('hint');
    expect(f[0].message).toContain('quickly');
    expect(f[0].message).toContain('easily');
    expect(f[0].message).not.toContain('{word}');
  });
  it('empty or whitespace input is ac-missing', () => {
    for (const t of ['', '   \n \n']) {
      const f = checkCriteria(t);
      expect(f.map((x) => x.ruleId)).toEqual(['ac-missing']);
      expect(f[0].message).toContain('Add at least one acceptance criterion');
    }
  });
  it('one finding per rule even with many bad criteria', () => {
    expect(ids('Given a\n\nGiven b\n\nGiven c')).toEqual(['ac-structure']);
  });
  it('rule severities and sources', () => {
    const sources = { 'ac-structure': 'north2006', 'ac-one-outcome': 'wake2003', 'ac-missing': 'jeffries2001', 'ac-untestable': 'wake2003' };
    for (const [id, source] of Object.entries(sources)) {
      expect(getRule(id).severity).toBe('hint');
      expect(getRule(id).sourceId).toBe(source);
    }
  });
  it('every ac-* rule example is a clean criterion set', () => {
    const acRules = RULES.filter((r) => r.id.startsWith('ac-'));
    expect(acRules.length).toBe(4);
    for (const r of acRules) expect(checkCriteria(r.example), r.id).toEqual([]);
  });
});

describe('checkCriteria: Jira-style input (final fix 6)', () => {
  it('ignores Scenario lines and heading lines that end with a colon', () => {
    expect(checkCriteria('Scenario: Lock my card\n' + GOOD)).toEqual([]);
    expect(checkCriteria('Scenario Outline: lock\n' + GOOD + '\n\nScenario: abroad\nGiven I am abroad\nWhen I pay\nThen it is approved')).toEqual([]);
    expect(checkCriteria('Acceptance criteria:\n' + GOOD)).toEqual([]);
    expect(checkCriteria('AC1:\n' + GOOD)).toEqual([]);
  });
  it('keeps a keyword line that ends with a colon', () => {
    expect(checkCriteria('Given these accounts:\nWhen I open the list\nThen I see both accounts')).toEqual([]);
  });
  it('strips "AC1:" and "AC 2:" prefixes like bullets', () => {
    expect(checkCriteria('AC1: Given my card is active\nWhen I pay\nThen it is approved\n\nAC 2: Given I am abroad\nWhen I pay\nThen it is approved')).toEqual([]);
    expect(checkCriteria('- AC1: Given my card is active\n- When I pay\n- Then it is approved')).toEqual([]);
    expect(ids('AC1: Given my card is active\nWhen I pay')).toEqual(['ac-structure']);
  });
  it('reads a one-line Given When Then without commas', () => {
    expect(checkCriteria('Given my card is active When I lock it Then purchases are declined')).toEqual([]);
    expect(checkCriteria('given my card is active when i lock it then purchases are declined')).toEqual([]);
    expect(checkCriteria('Given a bill is due When I open the app Then I see when it is due')).toEqual([]);
  });
  it('a one-line criterion out of order is still ac-structure', () => {
    expect(ids('Given my card is active Then purchases are declined When I lock it')).toEqual(['ac-structure']);
    expect(ids('Given my card is active When I lock it')).toEqual(['ac-structure']);
  });
  it('But after Then counts as another outcome, and the copy says so', () => {
    expect(ids(GOOD + '\nBut I get no email')).toEqual(['ac-one-outcome']);
    expect(getRule('ac-one-outcome').message).toContain('a second Then, or an And/But after the Then');
  });
});

describe('performance', () => {
  it('10,000-character criteria finish in under 50 ms', () => {
    const block = 'Given my card is active\nWhen I pay stuff\nThen I see it. Then more\nAnd again\n\n';
    const long = block.repeat(200).slice(0, 10000);
    expect(long.length).toBe(10000);
    checkCriteria(long); // warm-up
    const s = performance.now();
    const f = checkCriteria(long);
    expect(performance.now() - s).toBeLessThan(50);
    expect(f.map((x) => x.ruleId)).toEqual(expect.arrayContaining(['ac-one-outcome', 'unambiguous']));
  });
  it('a 10,000+ character punctuation-run word is fast', () => {
    const long = 'Given my card is active\nWhen I pay\nThen ' + '.'.repeat(10000) + 'paid, ' + ','.repeat(10000);
    checkCriteria(long);
    const s = performance.now();
    const f = checkCriteria(long);
    expect(performance.now() - s).toBeLessThan(50);
    expect(f).toEqual([]);
  });
  it('a huge one-line criterion with no commas is fast', () => {
    const long = 'Given ' + 'when then word '.repeat(700);
    checkCriteria(long);
    const s = performance.now();
    checkCriteria(long);
    expect(performance.now() - s).toBeLessThan(50);
  });
  it('a single huge line with no keywords is fast', () => {
    const long = 'word, '.repeat(1700);
    checkCriteria(long);
    const s = performance.now();
    checkCriteria(long);
    expect(performance.now() - s).toBeLessThan(50);
  });
});

describe('wellFormedCriteria', () => {
  it('counts criteria with a sound Given/When/Then structure', () => {
    expect(wellFormedCriteria('')).toBe(0);
    expect(wellFormedCriteria('G')).toBe(0);
    expect(wellFormedCriteria('Given I pay, When it clears, Then I see it')).toBe(1);
    expect(wellFormedCriteria('Given I pay\nWhen it clears\nThen I see it\n\nG')).toBe(1);
    expect(wellFormedCriteria('Given I pay\nWhen it clears\nThen I see it\n\nGiven I owe\nWhen it is late\nThen I am told')).toBe(2);
  });
});

describe('placeholder', () => {
  const PATTERN = 'Given <the starting situation>, When <the event>, Then <one result you can check>.';
  it('an unfilled Given/When/Then pattern gets a firm placeholder finding and is not well formed', () => {
    const f = checkCriteria(PATTERN);
    const p = f.find((x) => x.ruleId === 'placeholder');
    expect(p?.severity).toBe('firm');
    expect(p?.message).toBe('Replace <the starting situation> with your own words.');
    expect(p?.fix).toMatch(/^Replace <the starting situation> with your own words/);
    expect(wellFormedCriteria(PATTERN)).toBe(0);
  });
  it('one placeholder left in an otherwise filled criterion still blocks and is not well formed', () => {
    const t = 'Given my card is active, When a purchase is flagged, Then <one result you can check>.';
    expect(ids(t)).toContain('placeholder');
    expect(wellFormedCriteria(t)).toBe(0);
  });
  it('a filled criterion next to an unfilled pattern: only the filled one counts', () => {
    expect(wellFormedCriteria(`Given my card is active, When I lock it, Then purchases are declined.\n${PATTERN}`)).toBe(1);
  });
  it('criteria without angle-bracket tokens are unaffected', () => {
    expect(checkCriteria(GOOD)).toEqual([]);
    expect(ids('Given my balance is < 100, When a bill is due, Then I get a warning.')).toEqual([]);
  });
});

describe('empty and broken criteria say what is missing', () => {
  const ac = (t: string) => checkCriteria(t).find((f) => f.ruleId === 'ac-structure');
  it.each([
    ['Given, When, Then', 'This criterion has nothing after “Given”, “When” and “Then”.'],
    ['Given a bill When pay Then', 'This criterion has nothing after “Then”.'],
    ['Given x, When y, Then z', 'This criterion has nothing after “Given”, “When” and “Then”.'],
    ['Given a bill is due, When I pay it.', 'This criterion is missing its Then.'],
    ['Then it is paid', 'This criterion is missing its Given and When.'],
    ['When I pay it, Given a bill is due, Then it shows as paid.', 'This criterion has its parts out of order.'],
    ['It should be paid', 'This criterion is not in Given, When, Then form.'],
  ])('%s', (text, message) => {
    expect(ac(text)?.message).toBe(message);
    expect(ac(text)?.fix.startsWith(message)).toBe(true);
    expect(wellFormedCriteria(text)).toBe(0);
  });
  it('names each criterion by number when there are several', () => {
    const text = [
      'Given a bill is due, When I pay it, Then it shows as paid.',
      'Given a bill is late, When I open it.',
      'Given a bill is paid, When I open it, Then I see the date.',
      'When I cancel, Given a payment is pending, Then it is not sent.',
    ].join('\n');
    expect(ac(text)?.message).toBe('Criterion 2 is missing its Then. Criterion 4 has its parts out of order.');
    expect(wellFormedCriteria(text)).toBe(2);
  });
  it('a one-line When, Then after a finished criterion counts as the next one', () => {
    expect(ac('Given a bill is due, When I pay it, Then it shows as paid.\nWhen I cancel, then it is not sent.')?.message).toBe('Criterion 2 is missing its Given.');
  });
  it('sums up when every criterion has the same problem, and stops listing after three', () => {
    expect(ac('- The total drops\n\n- The coupon expires')?.message).toBe('None of these criteria are in Given, When, Then form.');
    const text = `${GOOD}\n${'Given a bill is late\n'.repeat(5)}`;
    expect(ac(text)?.message).toMatch(/^Criterion 2 .* Criterion 4 is missing its When and Then\. 2 more need the same check\.$/);
  });
  it('names the criterion that has two outcomes', () => {
    expect(checkCriteria(`${GOOD}\n\n${GOOD}\nAnd I get an email`)[0].message).toContain('Criterion 2 has more than one outcome');
  });
  it('blank lines between the parts and bold keywords are fine', () => {
    expect(checkCriteria('Given a valid coupon\n\nWhen I apply it\n\nThen the total drops by 10%')).toEqual([]);
    expect(checkCriteria('**Given** a valid coupon\n**When** I apply it\n**Then** the total drops by 10%')).toEqual([]);
  });
});

describe('ac-untestable', () => {
  const g = (then: string) => `Given I am signed in, When I send money, Then ${then}`;
  it.each(['it works.', 'everything works', 'the app works', 'the transfer should work', 'it is processed properly', 'it works as expected', 'the experience is good.', 'I am sent to a page that works correctly'])(
    'flags "%s" and does not count it as sound',
    (then) => {
      expect(ids(g(then))).toContain('ac-untestable');
      expect(wellFormedCriteria(g(then))).toBe(0);
    },
  );
  it.each(['it works the same day.', 'my old password stops working', 'my balance shows $30', 'I see the works by that artist', 'the shop is open until 9 pm'])(
    'leaves "%s" alone',
    (then) => {
      expect(ids(g(then))).toEqual([]);
    },
  );
  it('reads only the result, not the Given or When', () => {
    expect(ids('Given my card works properly, When I pay, Then I see a receipt.')).toEqual([]);
  });
});

describe('a second result joined on one line', () => {
  const g = (then: string) => `Given I bought a day pass, When I tap after midnight, Then ${then}`;
  it.each([
    'I pay a normal fare, and the pass shows as expired.',
    'I pay a normal fare, and I get a text.',
    'my balance shows $30, but no email is sent.',
  ])('"%s" counts as two, like an And on its own line', (then) => {
    expect(ids(g(then))).toEqual(['ac-one-outcome']);
  });
  it.each([
    'I see the payee, the amount, and the date of the payment.',
    'I see the payee and the amount.',
    'I am not charged for any trip that day, even when I change buses.',
    'I see my balance, and nothing else.',
  ])('"%s" is one result', (then) => {
    expect(ids(g(then))).toEqual([]);
  });
});

describe('titles and mixed punctuation', () => {
  it('reads a plain line above a Given as a title', () => {
    expect(checkCriteria('Expired coupon\nGiven an expired coupon\nWhen I apply it\nThen I see a refusal message')).toEqual([]);
    expect(checkCriteria('Acceptance criteria\nGiven a valid coupon, When I apply it, Then the total drops by 10%')).toEqual([]);
  });
  it('reads a capitalized When and Then after a comma earlier in the line', () => {
    expect(checkCriteria('Given a valid coupon, my cart is over $50 When I apply it Then the total drops by 10%')).toEqual([]);
  });
});

describe('the learner\u2019s own story (Story Lab)', () => {
  const own = (t: string) => checkCriteria(t, { ownStory: true }).map((f) => f.ruleId);
  const LIST = '- The reset link works for 1 hour\n- The new password must have at least 12 characters\n- An expired link shows a message';
  it('accepts a plain checklist there, but not in a task that asks for Given, When, Then', () => {
    expect(own(LIST)).toEqual([]);
    expect(ids(LIST)).toEqual(['ac-structure']);
    expect(wellFormedCriteria(LIST)).toBe(0);
  });
  it('does not take two words, or a story in the wrong box, for a checklist', () => {
    expect(own('lorem ipsum')).toContain('ac-structure');
    expect(own('As a customer, I want to pay a bill, so that I avoid a late fee.')).toContain('ac-structure');
  });
  it('knows when the only criterion covers the normal case', () => {
    expect(onlyNormalCase('Given I have $50, When I send $20, Then my friend gets $20.')).toBe(true);
    expect(onlyNormalCase('Given my link is older than 1 hour, When I open it, Then I see it has expired.')).toBe(false);
    expect(onlyNormalCase('Given I have $50, When I send $20, Then my friend gets $20.\nGiven I have $5, When I send $20, Then I see a message.')).toBe(false);
    expect(onlyNormalCase('')).toBe(false);
    expect(own('Given I have $50, When I send $20, Then my friend gets $20.')).toEqual([]);
  });
});
