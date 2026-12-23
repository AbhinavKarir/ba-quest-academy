import { afterEach, describe, it, expect } from 'vitest';
import { checkStory } from './checkStory';
import { getRule } from './rules';

const story = (means: string, role = 'customer') => `As a ${role}, I want to ${means}, so that I save time.`;
const find = (t: string, id: string) => checkStory(t).find((f) => f.ruleId === id);

describe('atomic', () => {
  it('and / or / & / slash inside the means gives a hint', () => {
    for (const m of ['view and pay my bill', 'view or pay my bill', 'view & pay my bill', 'view/pay my bill']) {
      expect(find(story(m), 'atomic')?.severity, m).toBe('hint');
    }
  });
  it('conjunctions only in the role do not trigger', () => {
    expect(find(story('view my bill', 'sales and service rep'), 'atomic')).toBeUndefined();
  });
  it('conjunctions only in the so-that part do not trigger', () => {
    expect(find('As a customer, I want to view my bill, so that I can plan and save.', 'atomic')).toBeUndefined();
  });
  it('does not match inside other words', () => {
    expect(find(story('view my order history'), 'atomic')).toBeUndefined();
  });
  it('"as well as", "plus" and "then" joining two actions give a hint', () => {
    for (const m of [
      'rename our shared account as well as set a monthly limit',
      'view my bill plus pay it',
      'rename our shared account, then set a monthly limit',
      'add a supplier then pay them',
    ]) {
      expect(find(story(m), 'atomic')?.severity, m).toBe('hint');
    }
  });
  it('a comma followed by a second action verb gives a hint', () => {
    for (const m of ['rename our shared account, set a monthly limit', 'add a supplier, schedule a payment to them']) {
      expect(find(story(m), 'atomic')?.severity, m).toBe('hint');
    }
  });
  describe('the comma rule has its own verb list (parked item 3)', () => {
    const swap = (rule: 'atomic' | 'too-big', field: 'words' | 'commaVerbs', list: string[] | undefined) => {
      const r = getRule(rule) as { words?: string[]; commaVerbs?: string[] };
      const before = r[field];
      r[field] = list;
      return () => {
        r[field] = before;
      };
    };
    const comma = story('rename our shared account, set a monthly limit');
    const restores: (() => void)[] = [];
    afterEach(() => restores.splice(0).forEach((undo) => undo()));

    it('atomic has a commaVerbs list in content/rules.json', () => {
      expect(getRule('atomic').commaVerbs?.length).toBeGreaterThan(0);
      expect(getRule('atomic').commaVerbs).toContain('set');
    });
    it('the comma check reads commaVerbs, not the too-big list', () => {
      restores.push(swap('too-big', 'words', []));
      expect(find(comma, 'atomic')?.severity).toBe('hint');
      restores.push(swap('atomic', 'commaVerbs', ['view']));
      expect(find(comma, 'atomic')).toBeUndefined();
    });
    it('the too-big verb count ignores commaVerbs', () => {
      const big = story('view, send and pay my bills');
      expect(find(big, 'too-big')?.severity).toBe('hint');
      restores.push(swap('atomic', 'commaVerbs', []));
      expect(find(big, 'too-big')?.severity).toBe('hint');
      restores.push(swap('too-big', 'words', []));
      expect(find(big, 'too-big')).toBeUndefined();
    });
  });
  it('a comma before a phrase that is not an action does not trigger', () => {
    for (const m of [
      'see my balance, including pending purchases',
      'send money to my roommate, who banks elsewhere',
      'view my statement, sorted by date',
      'get an alert, even when I am abroad',
    ]) {
      expect(find(story(m), 'atomic'), m).toBeUndefined();
    }
  });
  it('the new joins in the role or the so-that part do not trigger', () => {
    expect(find('As a customer, I want to view my bill, so that I can plan, then save.', 'atomic')).toBeUndefined();
    expect(find('As a customer, I want to view my bill, so that I can save as well as plan.', 'atomic')).toBeUndefined();
  });
  it('words that only contain the new joins do not trigger', () => {
    for (const m of ['see my surplus', 'see my authentication history', 'view my pluses']) {
      expect(find(story(m), 'atomic'), m).toBeUndefined();
    }
  });
});

describe('atomic: two actions, not two nouns', () => {
  it.each([
    'see the date and amount of each payment',
    'see my income and expenses for the month',
    'search for flights by date and destination',
    'choose a morning or evening appointment',
    'see bus and train times together',
    'update my phone and email address',
    'see deposits and transfer fees',
    'compare fixed and variable rates',
  ])('"%s" is one feature', (m) => {
    expect(find(story(m), 'atomic'), m).toBeUndefined();
  });
  it.each([
    ['pay my bill and download my statement', 'and download'],
    ['book a visit and message my doctor', 'and message'],
    ['search and filter transactions', 'and filter'],
    ['see my balance and then transfer my savings', 'and transfer'],
    ['see my balance and i also want to pay a bill', 'and pay'],
    ['rename our account, set a limit', ', set'],
  ])('"%s" is two, and the card names the join', (m, join) => {
    const f = find(story(m), 'atomic');
    expect(f?.message).toContain(`“${join}”`);
    expect(f?.fix).toContain(`“${join}”`);
  });
});

describe('minimal', () => {
  it('brackets, e.g., see mockup, or two sentences give a likely finding', () => {
    for (const m of [
      'view my bill (PDF)',
      'view my bill [see below]',
      'view my bill, e.g. last month',
      'view my bill. See mockup',
      'view my bill, see mockup 3',
      'view my bill. Also print it',
    ]) {
      expect(find(story(m), 'minimal')?.severity, m).toBe('likely');
    }
  });
  it('a plain means and decimals do not trigger', () => {
    expect(find(story('see fees over $10.50 on my statement'), 'minimal')).toBeUndefined();
  });
});

describe('story-level minimal and false positives', () => {
  it('flags extra sentences, brackets and e.g. outside the means', () => {
    for (const t of [
      'As a customer, I want to view my bill, so that I save time. Also I want to print it.',
      'As a customer (retail), I want to view my bill, so that I save time.',
      'As a customer, I want to view my bill, so that I save time (e.g. fees).',
    ]) {
      expect(find(t, 'minimal')?.severity, t).toBe('likely');
    }
    expect(find('As a customer, I want to view my bill, so that I save time.', 'minimal')).toBeUndefined();
  });
  it('abbreviations do not look like sentence breaks', () => {
    expect(find(story('see fees of approx. 5 dollars'), 'minimal')).toBeUndefined();
    expect(find(story('message Dr. Smith about my loan'), 'minimal')).toBeUndefined();
    expect(find(story('see Inc. Ltd filings'), 'minimal')).toBeUndefined();
  });
  it('slash between digits is not an alternative', () => {
    expect(find(story('reach support 24/7'), 'atomic')).toBeUndefined();
    expect(find(story('see fees due 12/31'), 'atomic')).toBeUndefined();
    expect(find(story('view/pay my bill'), 'atomic')).toBeDefined();
  });
  it('unambiguous also scans the so-that part, problem-oriented does not', () => {
    const f = find('As a customer, I want to view my bill, so that I can do things easily.', 'unambiguous');
    expect(f?.message).toContain('“things”');
    expect(f?.message).toContain('“easily”');
    expect(find('As a customer, I want to view my bill, so that I can click less.', 'problem-oriented')).toBeUndefined();
  });
});

describe('problem-oriented', () => {
  it('UI and tech words give a hint', () => {
    for (const w of ['button', 'dropdown', 'database', 'SQL', 'API', 'click']) {
      expect(find(story(`${w} my bill`), 'problem-oriented')?.severity, w).toBe('hint');
    }
  });
  it('a plain story does not trigger', () => {
    expect(find(story('view my bill'), 'problem-oriented')).toBeUndefined();
  });
  it('calendar, menu and every spelling of drop-down give a hint', () => {
    for (const m of [
      'pick my travel dates from a calendar',
      'choose an account from a menu',
      'pick a payee from a drop down',
      'pick a payee from a drop-down',
      'pick a payee from a dropdown',
    ]) {
      expect(find(story(m), 'problem-oriented')?.severity, m).toBe('hint');
    }
  });
  it('"calendar year", "calendar month" and "calendar day" are periods, not screens', () => {
    for (const m of ['see the interest I earned this calendar year', 'see my spending for each calendar month', 'get paid within one calendar day']) {
      expect(find(story(m), 'problem-oriented'), m).toBeUndefined();
    }
  });
});

describe('unambiguous', () => {
  it('vague words give a hint that names the word', () => {
    for (const w of ['stuff', 'things', 'easy', 'fast', 'quickly', 'always', 'user-friendly']) {
      const f = find(story(`view my ${w} bill`), 'unambiguous');
      expect(f?.severity, w).toBe('hint');
      expect(f?.message, w).toContain(`“${w}”`);
      expect(f?.message).not.toContain('{word}');
    }
  });
  it('names every vague word found', () => {
    const f = find(story('view stuff quickly'), 'unambiguous');
    expect(f?.message).toContain('“stuff”');
    expect(f?.message).toContain('“quickly”');
  });
  it('words list lives in rules data', () => {
    expect(getRule('unambiguous').words).toContain('stuff');
  });
});

describe('too-big', () => {
  it('3+ verbs gives a hint', () => {
    expect(find(story('view, edit, delete my payees'), 'too-big')?.severity).toBe('hint');
    expect(find(story('view my payees'), 'too-big')).toBeUndefined();
  });
  it('25+ words gives a hint; 24 does not', () => {
    const w = (n: number) => Array(n).fill('payee').join(' ');
    expect(find(story(w(25)), 'too-big')?.severity).toBe('hint');
    expect(find(story(w(24)), 'too-big')).toBeUndefined();
  });
  it('uses wake2003 as source', () => {
    expect(getRule('too-big').sourceId).toBe('wake2003');
  });
});

describe('metadata', () => {
  it('sources and severities match the spec', () => {
    const want: Record<string, [string, string]> = {
      atomic: ['hint', 'lucassen2016'],
      minimal: ['likely', 'lucassen2016'],
      'problem-oriented': ['hint', 'lucassen2016'],
      unambiguous: ['hint', 'lucassen2016'],
      'too-big': ['hint', 'wake2003'],
    };
    for (const [id, [sev, src]] of Object.entries(want)) {
      expect(getRule(id).severity).toBe(sev);
      expect(getRule(id).sourceId).toBe(src);
    }
  });
  it('non-template text gets no wording findings', () => {
    expect(checkStory('stuff and things quickly').map((f) => f.ruleId)).toEqual(['well-formed', 'full-sentence']);
  });
});

describe('performance', () => {
  it('a 10,000-character run of punctuation is fast', () => {
    for (const run of ['.'.repeat(10000) + 'x', '-'.repeat(10000) + 'x', ',x'.repeat(5000), 'and '.repeat(2500)]) {
      const long = `As a customer, I want to pay ${run} and view my bill, so that I save time.`;
      checkStory(long);
      const s = performance.now();
      checkStory(long);
      expect(performance.now() - s, run.slice(0, 4)).toBeLessThan(50);
    }
  });
  it('10,000-character input finishes in under 50 ms', () => {
    const long = ('As a customer, I want to ' + 'view stuff and pay things (see mockup) click. '.repeat(300)).slice(0, 10000);
    expect(long.length).toBe(10000);
    checkStory(long); // warm-up
    const s = performance.now();
    const f = checkStory(long);
    expect(performance.now() - s).toBeLessThan(50);
    expect(f.some((x) => x.ruleId === 'atomic')).toBe(true);
  });
});
