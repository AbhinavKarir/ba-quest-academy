import { describe, expect, it } from 'vitest';
import { toJiraCsv, toMarkdown, type LabStory } from './exportStory';

const s = (over: Partial<LabStory> = {}): LabStory => ({
  story: 'As a user, I want to log in, so that I can see my data',
  criteria: 'Given a valid login\nThen the dashboard shows',
  priority: 'Must',
  ...over,
});

describe('toJiraCsv', () => {
  it('has the exact header and CRLF line endings', () => {
    const csv = toJiraCsv([s({ story: 'plain', criteria: 'ok' })]);
    expect(csv).toBe('Summary,Description,Issue Type,Priority\r\nplain,ok,Story,Highest');
  });

  it('returns header only for an empty list', () => {
    expect(toJiraCsv([])).toBe('Summary,Description,Issue Type,Priority');
  });

  it('quotes commas and keeps multi-line descriptions inside quotes', () => {
    const csv = toJiraCsv([s()]);
    expect(csv).toContain('"As a user, I want to log in, so that I can see my data"');
    expect(csv).toContain('"Given a valid login\nThen the dashboard shows"');
  });

  it('doubles embedded double quotes', () => {
    const csv = toJiraCsv([s({ story: 'say "hi"', criteria: 'x' })]);
    expect(csv).toContain('"say ""hi"""');
  });

  it('quotes fields containing CR', () => {
    const csv = toJiraCsv([s({ story: 'b\rc', criteria: 'x' })]);
    expect(csv).toContain('"b\rc"');
  });

  it('prefixes formula-looking cells with a single quote', () => {
    for (const ch of ['=', '+', '-', '@']) {
      const csv = toJiraCsv([s({ story: `${ch}CMD`, criteria: `${ch}X` })]);
      expect(csv).toContain(`'${ch}CMD,'${ch}X,Story`);
    }
  });

  it('maps priorities to Jira names', () => {
    const rows = (['Must', 'Should', 'Could', "Won't"] as const).map((priority) =>
      toJiraCsv([s({ priority, story: 'a', criteria: 'b' })]).split('\r\n')[1],
    );
    expect(rows).toEqual([
      'a,b,Story,Highest',
      'a,b,Story,High',
      'a,b,Story,Medium',
      'a,b,Story,Lowest',
    ]);
  });
});

describe('toMarkdown', () => {
  it('has a heading only for an empty list', () => {
    expect(toMarkdown([])).toBe('# User stories\n');
  });

  it('renders one ## per story with priority and criteria list', () => {
    const md = toMarkdown([s(), s({ story: 'Second', criteria: '\n  only one \n\n', priority: "Won't" })]);
    expect(md.match(/^## Story \d+$/gm)).toEqual(['## Story 1', '## Story 2']);
    expect(md).toContain('# User stories');
    expect(md).toContain('**Priority:** Must');
    expect(md).toContain('**Priority:** Won\u2019t');
    expect(md).toContain('**Acceptance criteria:**');
    expect(md).toContain('- Given a valid login\n- Then the dashboard shows');
    expect(md).toContain('- only one\n');
    expect(md).not.toMatch(/^- $/m);
  });

  it('strips existing list markers so bullets are not doubled', () => {
    const md = toMarkdown([
      s({ criteria: '- Given a\n* Given b\n• Given c\n1. Given d\n2) Given e\n12. Given f' }),
    ]);
    expect(md).toContain('- Given a\n- Given b\n- Given c\n- Given d\n- Given e\n- Given f\n');
    expect(md).not.toContain('- - ');
    expect(md).not.toMatch(/- \d/);
  });
});

describe('toJiraCsv list markers and guard hardening', () => {
  it('strips list markers from Description without adding an apostrophe', () => {
    const csv = toJiraCsv([s({ story: 'a', criteria: '- Given a\n* Given b\n1. Given c' })]);
    expect(csv).toBe('Summary,Description,Issue Type,Priority\r\na,"Given a\nGiven b\nGiven c",Story,Highest');
    expect(csv).not.toContain("'");
  });

  it('guards =SUM(a,b) and quotes it', () => {
    const csv = toJiraCsv([s({ story: '=SUM(a,b)', criteria: 'x' })]);
    expect(csv).toContain('"\'=SUM(a,b)"');
  });

  it('guards formulas after leading whitespace or tab', () => {
    expect(toJiraCsv([s({ story: ' =1+1', criteria: 'x' })])).toContain("' =1+1,");
    expect(toJiraCsv([s({ story: '\t=cmd', criteria: 'x' })])).toContain("'\t=cmd,");
  });
});
