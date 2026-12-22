import { describe, expect, it } from 'vitest';
import { checkCriteria, wellFormedCriteria } from './checkCriteria';
import { getRule, RULES } from './rules';
import references from '../../content/references.json';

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
    expect(ids('Given a\nAnd b\nWhen c\nAnd d\nThen e')).toEqual([]);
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
    for (const id of ['ac-structure', 'ac-one-outcome', 'ac-missing']) {
      expect(getRule(id).severity).toBe('hint');
      expect(getRule(id).sourceId).toBe('brockenbrough2025');
    }
    const ref = references.find((r) => r.id === 'brockenbrough2025');
    expect(ref?.url).toBe('https://doi.org/10.1145/3641555.3705183');
  });
  it('every ac-* rule example is a clean criterion set', () => {
    const acRules = RULES.filter((r) => r.id.startsWith('ac-'));
    expect(acRules.length).toBe(3);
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
    const long = 'Given a\nWhen b\nThen ' + '.'.repeat(10000) + 'x, ' + ','.repeat(10000);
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
    expect(wellFormedCriteria('Given x, When y, Then z')).toBe(1);
    expect(wellFormedCriteria('Given x\nWhen y\nThen z\n\nG')).toBe(1);
    expect(wellFormedCriteria('Given a\nWhen b\nThen c\n\nGiven d\nWhen e\nThen f')).toBe(2);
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
