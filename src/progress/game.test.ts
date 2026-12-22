import { describe, it, expect } from 'vitest';
import { defaultProgress, type Progress } from './store';
import { torontoDay } from './torontoDay';
import {
  XP,
  isUnlocked,
  nextLevel,
  passTask,
  passQuiz,
  answerExpert,
  currentStreak,
  MILESTONES,
  passChallenge,
  passCase,
} from './game';
import type { Challenge } from '../content/challenges';
import type { Level, Expert } from '../content/levels';

function lvl(n: number, taskIds: string[]): Level {
  return {
    id: `l${n}`,
    n,
    tasks: taskIds.map((id) => ({ id })),
    badge: { id: `b${n}`, name: `Badge ${n}`, reason: `Because ${n}` },
  } as unknown as Level;
}
const LEVELS: Level[] = [lvl(1, ['t1a']), lvl(2, ['t2a', 't2b']), lvl(3, ['t3a'])];
const EXPERT = {
  items: [{ id: 'e1' }, { id: 'e2' }],
  badge: { id: 'expert-badge', name: 'Expert', reason: 'All spotted' },
} as unknown as Expert;

const NOW = new Date('2027-01-14T15:00:00Z');
const DAY = '2027-01-14';

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.freeze(o);
    Object.values(o).forEach(deepFreeze);
  }
  return o;
}

describe('torontoDay', () => {
  it('uses the Toronto calendar day', () => {
    expect(torontoDay(new Date('2027-01-14T04:30:00Z'))).toBe('2027-01-13');
    expect(torontoDay(new Date('2027-01-14T05:30:00Z'))).toBe('2027-01-14');
  });
  it('handles daylight saving (EDT in July)', () => {
    expect(torontoDay(new Date('2027-07-15T03:30:00Z'))).toBe('2027-07-14');
    expect(torontoDay(new Date('2027-07-15T04:30:00Z'))).toBe('2027-07-15');
  });
});

describe('unlocking', () => {
  it('level 1 is always unlocked; others need the previous level completed', () => {
    const p = defaultProgress();
    expect(isUnlocked(LEVELS, p, 'l1')).toBe(true);
    expect(isUnlocked(LEVELS, p, 'l2')).toBe(false);
    p.completedLevels = ['l1'];
    expect(isUnlocked(LEVELS, p, 'l2')).toBe(true);
    expect(isUnlocked(LEVELS, p, 'l3')).toBe(false);
  });
  it('unknown id is not unlocked', () => {
    expect(isUnlocked(LEVELS, defaultProgress(), 'nope')).toBe(false);
  });
  it('nextLevel: none, some and all done', () => {
    const p = defaultProgress();
    expect(nextLevel(LEVELS, p)?.id).toBe('l1');
    p.completedLevels = ['l1'];
    expect(nextLevel(LEVELS, p)?.id).toBe('l2');
    p.completedLevels = ['l1', 'l2', 'l3'];
    expect(nextLevel(LEVELS, p)).toBeNull();
  });
  it('nextLevel works on unsorted input', () => {
    expect(nextLevel([LEVELS[2]!, LEVELS[0]!, LEVELS[1]!], defaultProgress())?.id).toBe('l1');
  });
});

describe('XP and completion', () => {
  it('first task pass gives 20, a repeat gives 0', () => {
    const a = passTask(LEVELS, defaultProgress(), 'l2', 't2a', NOW);
    expect(a.xpGained).toBe(XP.task);
    expect(XP.task).toBe(20);
    expect(a.progress.xp).toBe(20);
    const b = passTask(LEVELS, a.progress, 'l2', 't2a', NOW);
    expect(b.xpGained).toBe(0);
    expect(b.progress.xp).toBe(20);
    expect(b.progress.levels.l2?.tasksDone).toEqual(['t2a']);
  });
  it('quiz gives 30 once', () => {
    const a = passQuiz(LEVELS, defaultProgress(), 'l2', NOW);
    expect(a.xpGained).toBe(30);
    expect(a.progress.levels.l2?.quizPassed).toBe(true);
    const b = passQuiz(LEVELS, a.progress, 'l2', NOW);
    expect(b.xpGained).toBe(0);
    expect(b.progress.xp).toBe(30);
  });
  it('level does not complete until all tasks and the quiz are done', () => {
    let o = passTask(LEVELS, defaultProgress(), 'l2', 't2a', NOW);
    o = passQuiz(LEVELS, o.progress, 'l2', NOW);
    expect(o.levelCompleted).toBe(false);
    expect(o.progress.completedLevels).toEqual([]);
    expect(o.badgeEarned).toBeNull();
  });
  it('completes in either order, once, with the badge', () => {
    let o = passTask(LEVELS, defaultProgress(), 'l2', 't2a', NOW);
    o = passTask(LEVELS, o.progress, 'l2', 't2b', NOW);
    const done = passQuiz(LEVELS, o.progress, 'l2', NOW);
    expect(done.levelCompleted).toBe(true);
    expect(done.badgeEarned).toEqual({ id: 'b2', name: 'Badge 2', reason: 'Because 2' });
    expect(done.progress.completedLevels).toEqual(['l2']);
    expect(done.progress.badges).toEqual(['b2']);
    expect(done.progress.xp).toBe(70);

    // quiz first, then tasks
    let q = passQuiz(LEVELS, defaultProgress(), 'l2', NOW);
    q = passTask(LEVELS, q.progress, 'l2', 't2a', NOW);
    expect(q.levelCompleted).toBe(false);
    q = passTask(LEVELS, q.progress, 'l2', 't2b', NOW);
    expect(q.levelCompleted).toBe(true);
    expect(q.progress.badges).toEqual(['b2']);

    // replays never re-announce or duplicate
    const again = passQuiz(LEVELS, done.progress, 'l2', NOW);
    expect(again.levelCompleted).toBe(false);
    expect(again.badgeEarned).toBeNull();
    expect(again.progress.completedLevels).toEqual(['l2']);
    expect(again.progress.badges).toEqual(['b2']);
  });
  it('throws naming an unknown level or task', () => {
    expect(() => passTask(LEVELS, defaultProgress(), 'nope', 't', NOW)).toThrow(/nope/);
    expect(() => passTask(LEVELS, defaultProgress(), 'l1', 'ghost', NOW)).toThrow(/ghost/);
    expect(() => passQuiz(LEVELS, defaultProgress(), 'nope', NOW)).toThrow(/nope/);
  });
  it("throws for another level's real task id", () => {
    expect(() => passTask(LEVELS, defaultProgress(), 'l1', 't2a', NOW)).toThrow(/Unknown task id "t2a" in level "l1"/);
  });
  it('a level already in completedLevels earns nothing again, even if its levels entry was reset', () => {
    // A malformed levels field resets to {} on load, but completedLevels survives.
    const p: Progress = { ...defaultProgress(), xp: 70, completedLevels: ['l2'], badges: ['b2'] };
    const t = passTask(LEVELS, p, 'l2', 't2a', NOW);
    expect(t.xpGained).toBe(0);
    expect(t.progress.xp).toBe(70);
    expect(t.levelCompleted).toBe(false);
    const q = passQuiz(LEVELS, p, 'l2', NOW);
    expect(q.xpGained).toBe(0);
    expect(q.progress.xp).toBe(70);
    expect(q.progress.streak).toEqual(p.streak);
  });
  it('a completed level with a missing state still records the pass (Continue enables) at 0 XP', () => {
    const p: Progress = { ...defaultProgress(), xp: 70, completedLevels: ['l2'], badges: ['b2'], streak: { count: 3, lastDay: '2027-01-10' } };
    const t = passTask(LEVELS, p, 'l2', 't2a', NOW);
    expect(t.progress.levels.l2).toEqual({ tasksDone: ['t2a'], quizPassed: false });
    expect(t.xpGained).toBe(0);
    expect(t.progress.xp).toBe(70);
    expect(t.progress.streak).toEqual(p.streak);
    expect(t.levelCompleted).toBe(false);
    expect(t.badgeEarned).toBeNull();
    const q = passQuiz(LEVELS, t.progress, 'l2', NOW);
    expect(q.progress.levels.l2).toEqual({ tasksDone: ['t2a'], quizPassed: true });
    expect(q.xpGained).toBe(0);
    expect(q.progress.streak).toEqual(p.streak);
    expect(q.progress.completedLevels).toEqual(['l2']);
    expect(q.progress.badges).toEqual(['b2']);
    // A repeat stays a no-op.
    expect(passQuiz(LEVELS, q.progress, 'l2', NOW).progress).toEqual(q.progress);
  });
  it('allows passing a task on a locked level (UI guards locks)', () => {
    expect(passTask(LEVELS, defaultProgress(), 'l3', 't3a', NOW).xpGained).toBe(20);
  });
});

describe('expert mode', () => {
  it('correct first time gives 10 and records the item', () => {
    const o = answerExpert(defaultProgress(), 'e1', true, EXPERT, NOW);
    expect(o.xpGained).toBe(XP.expert);
    expect(XP.expert).toBe(10);
    expect(o.progress.expertDone).toEqual(['e1']);
    expect(o.badgeEarned).toBeNull();
  });
  it('repeat gives nothing', () => {
    const a = answerExpert(defaultProgress(), 'e1', true, EXPERT, NOW);
    const b = answerExpert(a.progress, 'e1', true, EXPERT, NOW);
    expect(b.xpGained).toBe(0);
    expect(b.progress.xp).toBe(10);
    expect(b.progress.expertDone).toEqual(['e1']);
  });
  it('wrong answers change nothing, streak included', () => {
    const p = defaultProgress();
    const o = answerExpert(p, 'e1', false, EXPERT, NOW);
    expect(o.xpGained).toBe(0);
    expect(o.progress).toEqual(p);
    expect(o.levelCompleted).toBe(false);
  });
  it('unknown item throws', () => {
    expect(() => answerExpert(defaultProgress(), 'zzz', true, EXPERT, NOW)).toThrow(/zzz/);
  });
  it('badge when every item is done, once', () => {
    const a = answerExpert(defaultProgress(), 'e1', true, EXPERT, NOW);
    const b = answerExpert(a.progress, 'e2', true, EXPERT, NOW);
    expect(b.badgeEarned).toEqual({ id: 'expert-badge', name: 'Expert', reason: 'All spotted' });
    expect(b.progress.badges).toEqual(['expert-badge']);
    const c = answerExpert(b.progress, 'e2', true, EXPERT, NOW);
    expect(c.badgeEarned).toBeNull();
    expect(c.progress.badges).toEqual(['expert-badge']);
  });
});

describe('streak by Toronto day', () => {
  const at2330 = new Date('2027-01-14T04:30:00Z'); // 23:30 on the 13th
  const at0030 = new Date('2027-01-14T05:30:00Z'); // 00:30 on the 14th
  it('first earning pass starts at 1', () => {
    const o = passTask(LEVELS, defaultProgress(), 'l1', 't1a', at2330);
    expect(o.progress.streak).toEqual({ count: 1, lastDay: '2027-01-13' });
  });
  it('consecutive Toronto days add one even 1 hour apart', () => {
    const a = passTask(LEVELS, defaultProgress(), 'l1', 't1a', at2330);
    const b = passQuiz(LEVELS, a.progress, 'l1', at0030);
    expect(b.progress.streak).toEqual({ count: 2, lastDay: '2027-01-14' });
  });
  it('same Toronto day adds nothing', () => {
    const a = passTask(LEVELS, defaultProgress(), 'l1', 't1a', at0030);
    const b = passQuiz(LEVELS, a.progress, 'l1', new Date('2027-01-14T20:00:00Z'));
    expect(b.progress.streak).toEqual({ count: 1, lastDay: '2027-01-14' });
  });
  it('a gap resets to 1', () => {
    const p: Progress = { ...defaultProgress(), streak: { count: 5, lastDay: '2027-01-10' } };
    const o = passTask(LEVELS, p, 'l1', 't1a', NOW);
    expect(o.progress.streak).toEqual({ count: 1, lastDay: DAY });
  });
  it('month and year boundaries', () => {
    const mar: Progress = { ...defaultProgress(), streak: { count: 3, lastDay: '2027-02-28' } };
    expect(passTask(LEVELS, mar, 'l1', 't1a', new Date('2027-03-01T17:00:00Z')).progress.streak).toEqual({
      count: 4,
      lastDay: '2027-03-01',
    });
    const jan: Progress = { ...defaultProgress(), streak: { count: 3, lastDay: '2026-12-31' } };
    expect(passTask(LEVELS, jan, 'l1', 't1a', new Date('2027-01-01T17:00:00Z')).progress.streak).toEqual({
      count: 4,
      lastDay: '2027-01-01',
    });
  });
  it('leap day', () => {
    const p: Progress = { ...defaultProgress(), streak: { count: 1, lastDay: '2028-02-29' } };
    expect(passTask(LEVELS, p, 'l1', 't1a', new Date('2028-03-01T17:00:00Z')).progress.streak.count).toBe(2);
  });
  it('DST change days stay consecutive', () => {
    const p: Progress = { ...defaultProgress(), streak: { count: 1, lastDay: '2027-03-13' } };
    expect(passTask(LEVELS, p, 'l1', 't1a', new Date('2027-03-14T17:00:00Z')).progress.streak.count).toBe(2);
    const q: Progress = { ...defaultProgress(), streak: { count: 1, lastDay: '2027-11-06' } };
    expect(passTask(LEVELS, q, 'l1', 't1a', new Date('2027-11-07T17:00:00Z')).progress.streak.count).toBe(2);
  });
  it('replays (no XP) do not touch the streak', () => {
    const a = passTask(LEVELS, defaultProgress(), 'l1', 't1a', at2330);
    const b = passTask(LEVELS, a.progress, 'l1', 't1a', new Date('2027-02-20T12:00:00Z'));
    expect(b.progress.streak).toEqual(a.progress.streak);
  });
});

describe('currentStreak', () => {
  const at2330 = new Date('2027-01-14T04:30:00Z'); // 23:30 on the 13th in Toronto
  it('counts a streak whose last day is today or yesterday in Toronto', () => {
    expect(currentStreak({ count: 4, lastDay: '2027-01-14' }, NOW)).toBe(4);
    expect(currentStreak({ count: 4, lastDay: '2027-01-13' }, NOW)).toBe(4);
  });
  it('is 0 once a day has been missed, or with no streak yet', () => {
    expect(currentStreak({ count: 4, lastDay: '2027-01-12' }, NOW)).toBe(0);
    expect(currentStreak({ count: 0, lastDay: null }, NOW)).toBe(0);
  });
  it('uses the Toronto day, not UTC', () => {
    // 04:30 UTC on the 14th is still the 13th in Toronto, so the 12th counts as yesterday.
    expect(currentStreak({ count: 2, lastDay: '2027-01-12' }, at2330)).toBe(2);
    expect(currentStreak({ count: 2, lastDay: '2027-01-11' }, at2330)).toBe(0);
  });
});

describe('purity', () => {
  it('does not mutate frozen input', () => {
    const p = deepFreeze(defaultProgress());
    const a = passTask(LEVELS, p, 'l1', 't1a', NOW);
    const b = passQuiz(LEVELS, a.progress, 'l1', NOW);
    const c = answerExpert(deepFreeze(defaultProgress()), 'e1', true, EXPERT, NOW);
    expect(p).toEqual(defaultProgress());
    expect(b.progress).not.toBe(a.progress);
    expect(c.progress.expertDone).toEqual(['e1']);
  });
  it('input unchanged by structuredClone comparison, including no-op calls', () => {
    const base = passTask(LEVELS, defaultProgress(), 'l1', 't1a', NOW).progress;
    const snap = structuredClone(base);
    passTask(LEVELS, base, 'l1', 't1a', NOW);
    passQuiz(LEVELS, base, 'l1', NOW);
    answerExpert(base, 'e1', false, EXPERT, NOW);
    expect(base).toEqual(snap);
  });
});

function chals(n: number): Challenge[] {
  return Array.from({ length: n }, (_, i) => ({ id: `c${i + 1}`, kind: 'spot' }) as unknown as Challenge);
}

describe('challenges', () => {
  it('XP constants', () => {
    expect(XP.challenge).toBe(15);
    expect(XP.case).toBe(40);
  });

  it('MILESTONES are the three defined badges', () => {
    expect(MILESTONES.map((m) => [m.id, m.name, m.at])).toEqual([
      ['badge-challenger', 'Challenger', 5],
      ['badge-all-challenges', 'Clean sweep', 'all'],
      ['badge-case-study', 'Case closed', 'case'],
    ]);
  });

  it('first pass earns 15 XP, records the id and moves the streak', () => {
    const o = passChallenge(defaultProgress(), 'c1', chals(8), NOW);
    expect(o.xpGained).toBe(15);
    expect(o.progress.xp).toBe(15);
    expect(o.progress.challengesDone).toEqual(['c1']);
    expect(o.progress.streak).toEqual({ count: 1, lastDay: DAY });
    expect(o.levelCompleted).toBe(false);
    expect(o.badgeEarned).toBeNull();
  });

  it('a repeat changes nothing: no XP, no streak move', () => {
    const first = passChallenge(defaultProgress(), 'c1', chals(8), NOW).progress;
    const later = new Date('2027-01-15T15:00:00Z');
    const o = passChallenge(first, 'c1', chals(8), later);
    expect(o.xpGained).toBe(0);
    expect(o.progress).toEqual(first);
    expect(o.progress).not.toBe(first);
    expect(o.progress.streak).toEqual({ count: 1, lastDay: DAY });
  });

  it('an unknown id throws, naming it', () => {
    expect(() => passChallenge(defaultProgress(), 'nope', chals(3), NOW)).toThrow(/nope/);
  });

  it('the fifth challenge earns Challenger once', () => {
    let p = defaultProgress();
    const all = chals(8);
    for (let i = 1; i <= 4; i++) {
      const o = passChallenge(p, `c${i}`, all, NOW);
      expect(o.badgeEarned).toBeNull();
      p = o.progress;
    }
    const o = passChallenge(p, 'c5', all, NOW);
    expect(o.badgeEarned).toEqual({ id: 'badge-challenger', name: 'Challenger', reason: 'You finished five challenges.' });
    expect(o.progress.badges).toEqual(['badge-challenger']);
    const o6 = passChallenge(o.progress, 'c6', all, NOW);
    expect(o6.badgeEarned).toBeNull();
    expect(o6.progress.badges).toEqual(['badge-challenger']);
  });

  it('stale challengesDone ids (no longer in content) do not count toward five', () => {
    const all = chals(8);
    const p = { ...defaultProgress(), challengesDone: ['gone-1', 'gone-2', 'c1', 'c2', 'c3'] };
    const o = passChallenge(p, 'c4', all, NOW);
    expect(o.badgeEarned).toBeNull();
    expect(o.progress.badges).toEqual([]);
    const o5 = passChallenge(o.progress, 'c5', all, NOW);
    expect(o5.badgeEarned?.id).toBe('badge-challenger');
  });

  it('finishing every challenge earns Clean sweep', () => {
    let p = defaultProgress();
    const all = chals(6);
    let last = passChallenge(p, 'c1', all, NOW);
    for (let i = 2; i <= 6; i++) {
      p = last.progress;
      last = passChallenge(p, `c${i}`, all, NOW);
    }
    expect(last.badgeEarned?.id).toBe('badge-all-challenges');
    expect(last.progress.badges).toContain('badge-all-challenges');
    expect(last.progress.badges).toContain('badge-challenger');
  });

  it('when one pass earns two badges, the first in MILESTONES order is reported and both are stored', () => {
    const all = chals(5);
    let p = defaultProgress();
    for (let i = 1; i <= 4; i++) p = passChallenge(p, `c${i}`, all, NOW).progress;
    const o = passChallenge(p, 'c5', all, NOW);
    expect(o.badgeEarned?.id).toBe('badge-challenger');
    expect(o.progress.badges).toEqual(['badge-challenger', 'badge-all-challenges']);
  });

  it('does not re-report a badge already held', () => {
    const p = { ...defaultProgress(), badges: ['badge-challenger'] };
    const all = chals(5);
    let q = p;
    for (let i = 1; i <= 4; i++) q = passChallenge(q, `c${i}`, all, NOW).progress;
    const o = passChallenge(q, 'c5', all, NOW);
    expect(o.badgeEarned?.id).toBe('badge-all-challenges');
    expect(o.progress.badges).toEqual(['badge-challenger', 'badge-all-challenges']);
  });
});

describe('case studies', () => {
  it('first pass earns 40 XP, records the id, earns Case closed and moves the streak', () => {
    const o = passCase(defaultProgress(), 'k1', NOW);
    expect(o.xpGained).toBe(40);
    expect(o.progress.casesDone).toEqual(['k1']);
    expect(o.progress.streak).toEqual({ count: 1, lastDay: DAY });
    expect(o.badgeEarned).toEqual({ id: 'badge-case-study', name: 'Case closed', reason: 'You finished a case study.' });
    expect(o.progress.badges).toEqual(['badge-case-study']);
    expect(o.levelCompleted).toBe(false);
  });

  it('a repeat earns nothing', () => {
    const first = passCase(defaultProgress(), 'k1', NOW).progress;
    const o = passCase(first, 'k1', new Date('2027-01-15T15:00:00Z'));
    expect(o.xpGained).toBe(0);
    expect(o.badgeEarned).toBeNull();
    expect(o.progress).toEqual(first);
    expect(o.progress.streak).toEqual({ count: 1, lastDay: DAY });
  });

  it('a second case earns XP but no second badge', () => {
    const first = passCase(defaultProgress(), 'k1', NOW).progress;
    const o = passCase(first, 'k2', NOW);
    expect(o.xpGained).toBe(40);
    expect(o.badgeEarned).toBeNull();
    expect(o.progress.badges).toEqual(['badge-case-study']);
    expect(o.progress.casesDone).toEqual(['k1', 'k2']);
  });
});

describe('purity of challenge and case passes', () => {
  it('does not mutate frozen input', () => {
    const p = deepFreeze(defaultProgress());
    const a = passChallenge(p, 'c1', chals(5), NOW);
    const b = passCase(p, 'k1', NOW);
    passChallenge(deepFreeze(a.progress), 'c1', chals(5), NOW);
    passCase(deepFreeze(b.progress), 'k1', NOW);
    expect(p).toEqual(defaultProgress());
    expect(a.progress.challengesDone).toEqual(['c1']);
    expect(b.progress.casesDone).toEqual(['k1']);
  });
});
