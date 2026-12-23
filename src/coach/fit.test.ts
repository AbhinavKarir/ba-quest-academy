import { describe, expect, it } from 'vitest';
import { checkCriteria, criteriaGate } from './checkCriteria';
import { checkStory } from './checkStory';
import { checkFit, mentions, type Expect } from './fit';
import { passes } from './summary';
import { loadLevels } from '../content/levels';
import { loadChallenges } from '../content/challenges';
import { loadCases } from '../content/cases';
import { evaluateDraft } from '../zones/cases/evaluate';

const OPTS = { template: 'connextra-with-ends' } as const;
const NONSENSE = 'As a banana, I want to fly to the moon, so that I can eat cheese.';
const NONSENSE_CRITERIA = 'Given the moon is full, When the cow jumps, Then the dish runs away with the spoon.';

type Task = { id: string; expect?: Expect; mustClear?: string[]; starter?: string };
const tasks: Task[] = [
  ...loadLevels().flatMap((l) => l.tasks),
  ...loadChallenges().flatMap((c) => (c.kind === 'fix' ? [c] : [])),
];
const fit = (task: Task, story: string) => {
  const found = checkStory(story, OPTS);
  return checkFit(story, task.expect?.story, found, task.mustClear);
};

/** Several ways a person could fairly answer each task. None may be called off task. */
const FAIR: Record<string, string[]> = {
  'write-balance-story': [
    'As a bakery owner, I want to check my balance, so that I can pay my supplier.',
    'As a small business owner, I want to know how much I have left, so that I do not bounce a payment.',
    'As the owner of a bakery, I want to see the money in my business account, so that I can pay for flour.',
    'As a baker, I want to see my available funds, so that I know if I can order supplies.',
  ],
  'write-alert-story': [
    'As a renter, I want to be warned when my balance is low, so that my rent payment does not bounce.',
    'As a tenant, I want to get a text when I have less than $500 in my account, so that I can top it up.',
    'As a chequing account holder, I want to know when my account drops below my rent, so that I avoid a fee.',
    'As a renter, I want a notification before my funds run out, so that I can move money in time.',
  ],
  'clean-payment-story': [
    'As a customer, I want to pay a friend back, so that I do not owe them for concert tickets.',
    'As a concert goer, I want to send money to a friend, so that we are even.',
    'As a customer, I want to transfer my share of the tickets to a friend, so that we split the cost.',
    'As a customer, I want to settle up with a friend from my phone, so that I do not need cash.',
  ],
  'write-account-story': [
    'As a college student, I want to open a chequing account, so that I can get paid by my employer.',
    'As a student, I want to get a debit card, so that I can buy lunch without cash.',
    'As a student, I want my pay to be deposited automatically, so that I do not visit a branch.',
  ],
  'alert-sent': [
    'As a credit card holder, I want to get an alert when a purchase looks unusual, so that I can stop fraud early.',
    'As a traveller, I want to be told when my card is used in a new country, so that I can block it.',
    'As a cardholder on vacation, I want a text about strange transactions, so that I can act fast enough to stop them.',
  ],
  'confirm-it-was-me': [
    'As a credit card holder, I want to confirm that a purchase was mine, so that my card keeps working.',
    'As a traveller, I want to tell my bank I made a transaction, so that my card is not blocked.',
    'As a cardholder, I want to approve a flagged charge, so that I can keep shopping.',
    'As a cardholder, I want to reply yes to a fraud alert, so that my payment goes through.',
  ],
  'report-fraud': [
    'As a credit card holder, I want to report a purchase I did not make, so that I am not charged for it.',
    'As a cardholder, I want to tell the bank a charge was not mine, so that I get my money back.',
    'As a cardholder, I want to dispute a transaction, so that I am refunded.',
  ],
  'write-preapproval-slice': [
    'As a self-employed buyer, I want to see how much I can borrow, so that I know what to bid.',
    'As a home buyer, I want to get a mortgage estimate from my income, so that I can set a budget.',
    'As a freelancer, I want to upload my tax documents, so that the bank can check my income.',
  ],
  'withdraw-consent': [
    'As a customer, I want to withdraw an app\u2019s access to my account, so that it no longer sees my spending.',
    'As a bank customer, I want to stop sharing my data with a budgeting app, so that my information stays private.',
    'As a customer, I want to disconnect a budgeting app, so that it cannot read my transactions.',
    'As a customer, I want to revoke consent for an app I no longer use, so that my data is safe.',
  ],
  'stub-reason': ['As a tutor, I want to deposit a cheque from my phone, so that I do not miss work.'],
  'two-in-one': [
    'As a joint account holder, I want to set a monthly spending limit, so that we stick to our budget.',
    'As a joint account holder, I want to rename our account, so that we can tell it apart from the others.',
  ],
  'notes-in-story': ['As a customer, I want to update my mailing address, so that my mail reaches my new home.'],
  'screen-not-need': ['As a credit card holder, I want to tell my bank when I am abroad, so that my card is not declined.'],
  'vague-dispute': ['As a nurse, I want to dispute a charge from my phone, so that I can do it on a 10 minute break.'],
  'whole-journey': ['As a business owner, I want to pay one supplier online, so that I can stop writing cheques.'],
};

describe('every writing task checks that the answer is about the task', () => {
  it('has ideas for every task, and criteria ideas where criteria are asked for', () => {
    for (const t of tasks) expect(t.expect?.story.length, t.id).toBeGreaterThan(0);
    for (const l of loadLevels()) for (const t of l.tasks) {
      expect(t.expect?.criteria !== undefined, t.id).toBe(t.kind === 'story+criteria');
    }
    for (const c of loadCases()) expect(c.task.expect?.criteria, c.id).toBeDefined();
  });

  it('the nonsense story has the right shape, so only the fit check stops it', () => {
    expect(checkStory(NONSENSE, OPTS)).toEqual([]);
    expect(checkCriteria(NONSENSE_CRITERIA)).toEqual([]);
  });

  describe.each(tasks.map((t) => [t.id, t] as const))('%s', (id, task) => {
    it('blocks nonsense', () => {
      const f = fit(task, NONSENSE);
      expect(f.map((x) => x.ruleId)).toEqual(['off-task']);
      expect(passes(f)).toBe(false);
      expect(f[0].message).toMatch(/^This doesn\u2019t mention .+ yet\.$/);
      expect(f[0].fix).toMatch(/such as \u201C.+\u201D or \u201C.+\u201D\.$/);
      expect(f[0].fix).not.toMatch(/[{}]/);
    });
    it('lets every fair answer through', () => {
      expect(FAIR[id]?.length, id).toBeGreaterThan(0);
      for (const story of FAIR[id]) {
        for (const idea of task.expect?.story ?? []) expect(mentions(story, idea), `${idea.idea}: ${story}`).toBe(true);
      }
    });
    it('the starter is about the task', () => {
      for (const idea of task.expect?.story ?? []) expect(mentions(task.starter ?? '', idea), idea.idea).toBe(true);
    });
    it('blocks nonsense criteria', () => {
      if (!task.expect?.criteria) return;
      const found = checkCriteria(NONSENSE_CRITERIA);
      const f = checkFit(NONSENSE_CRITERIA, task.expect.criteria, found, criteriaGate(NONSENSE_CRITERIA));
      expect(f.map((x) => x.ruleId)).toEqual(['off-task']);
    });
  });
});

describe('case studies', () => {
  it.each(loadCases().map((c) => [c.id, c] as const))('%s: model answers pass, nonsense does not', (_id, c) => {
    for (const m of c.model) {
      expect(evaluateDraft(m, c.task.expect).ok, m.story).toBe(true);
    }
    const good = c.model[0];
    expect(evaluateDraft({ ...good, story: NONSENSE }, c.task.expect)).toMatchObject({ storyOk: false, criteriaOk: true });
    expect(evaluateDraft({ ...good, criteria: NONSENSE_CRITERIA }, c.task.expect)).toMatchObject({ storyOk: true, criteriaOk: false });
  });
});

describe('checkFit', () => {
  const ideas = [{ idea: 'the balance', words: ['balance', 'money', 'fund*'] }];
  it('waits until there is nothing else to fix, and stays quiet on blank text', () => {
    const half = 'As a banana, I want to fly to the moon';
    expect(checkFit(half, ideas, checkStory(half, OPTS))).toEqual([]);
    expect(checkFit('', ideas, [])).toEqual([]);
    expect(checkFit(NONSENSE, undefined, [])).toEqual([]);
  });
  it('matches whole words, stems with a star, and either kind of quote', () => {
    expect(mentions('My BALANCE.', ideas[0])).toBe(true);
    expect(mentions('imbalanced', ideas[0])).toBe(false);
    expect(mentions('refunds', ideas[0])).toBe(false);
    expect(mentions('(funding)', ideas[0])).toBe(true);
    const quote = { idea: 'x', words: ['aa', 'bb', 'didn\u2019t make'] };
    expect(mentions("I didn't make it", quote)).toBe(true);
  });
  it('is fast on very long input', () => {
    const long = 'word '.repeat(4000);
    const s = performance.now();
    mentions(long, ideas[0]);
    expect(performance.now() - s).toBeLessThan(50);
  });
});
