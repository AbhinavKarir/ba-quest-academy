import type { Challenge } from '../content/challenges';
import type { Expert, Level } from '../content/levels';
import type { Progress } from './store';
import { previousDay, torontoDay } from './torontoDay';

export const XP = { task: 20, quiz: 30, expert: 10, challenge: 15, case: 40 } as const;

export type Milestone = { id: string; name: string; reason: string; at: number | 'all' | 'case' };

/** Milestone badges for challenges and case studies, in the order they are reported. */
export const MILESTONES: readonly Milestone[] = [
  { id: 'badge-challenger', name: 'Challenger', reason: 'You finished five challenges.', at: 5 },
  { id: 'badge-all-challenges', name: 'Clean sweep', reason: 'You finished every challenge.', at: 'all' },
  { id: 'badge-case-study', name: 'Case closed', reason: 'You finished a case study.', at: 'case' },
];

export type Outcome = {
  progress: Progress;
  xpGained: number;
  levelCompleted: boolean;
  badgeEarned: { id: string; name: string; reason: string } | null;
};

/** Level 1 is always open; any other level opens when the previous level (by n) is completed. */
export function isUnlocked(levels: Level[], p: Progress, id: string): boolean {
  const level = levels.find((l) => l.id === id);
  if (!level) return false;
  if (level.n === 1) return true;
  const prev = levels.find((l) => l.n === level.n - 1);
  return prev !== undefined && p.completedLevels.includes(prev.id);
}

/** The lowest-n unlocked level that is not completed, or null when none is left. */
export function nextLevel(levels: Level[], p: Progress): Level | null {
  const sorted = [...levels].sort((a, b) => a.n - b.n);
  return sorted.find((l) => !p.completedLevels.includes(l.id) && isUnlocked(levels, p, l.id)) ?? null;
}

function cloneProgress(p: Progress): Progress {
  const levels: Progress['levels'] = {};
  for (const [id, v] of Object.entries(p.levels)) levels[id] = { tasksDone: [...v.tasksDone], quizPassed: v.quizPassed };
  return {
    ...p,
    completedLevels: [...p.completedLevels],
    badges: [...p.badges],
    streak: { ...p.streak },
    labBacklog: [...p.labBacklog],
    labStories: p.labStories.map((s) => ({ ...s })),
    sound: { ...p.sound },
    levels,
    expertDone: [...p.expertDone],
    challengesDone: [...p.challengesDone],
    casesDone: [...p.casesDone],
    drafts: Object.fromEntries(Object.entries(p.drafts).map(([k, d]) => [k, { ...d }])),
  };
}

function noChange(p: Progress): Outcome {
  return { progress: cloneProgress(p), xpGained: 0, levelCompleted: false, badgeEarned: null };
}

/** Streak moves only on an XP-earning pass: same day unchanged, previous day +1, otherwise 1. */
function bumpStreak(streak: Progress['streak'], now: Date): Progress['streak'] {
  const today = torontoDay(now);
  if (streak.lastDay === today) return { ...streak };
  if (streak.lastDay !== null && streak.lastDay === previousDay(today)) {
    return { count: streak.count + 1, lastDay: today };
  }
  return { count: 1, lastDay: today };
}

/**
 * The streak to show now: its count while the last XP day is today or yesterday in Toronto,
 * otherwise 0 (a day was missed; the stored count resets on the next XP-earning pass).
 */
export function currentStreak(streak: Progress['streak'], now: Date): number {
  if (streak.lastDay === null) return 0;
  const today = torontoDay(now);
  return streak.lastDay === today || streak.lastDay === previousDay(today) ? streak.count : 0;
}

function findLevel(levels: Level[], levelId: string): Level {
  const level = levels.find((l) => l.id === levelId);
  if (!level) throw new Error(`Unknown level id "${levelId}"`);
  return level;
}

/** Awards XP, updates the streak and completes the level when every task and the quiz are done. */
function award(next: Progress, level: Level, xp: number, now: Date): Outcome {
  next.xp += xp;
  next.streak = bumpStreak(next.streak, now);
  const state = next.levels[level.id]!;
  const complete =
    state.quizPassed && level.tasks.every((t) => state.tasksDone.includes(t.id));
  let levelCompleted = false;
  let badgeEarned: Outcome['badgeEarned'] = null;
  if (complete && !next.completedLevels.includes(level.id)) {
    next.completedLevels.push(level.id);
    levelCompleted = true;
    if (!next.badges.includes(level.badge.id)) {
      next.badges.push(level.badge.id);
      badgeEarned = { id: level.badge.id, name: level.badge.name, reason: level.badge.reason };
    }
  }
  return { progress: next, xpGained: xp, levelCompleted, badgeEarned };
}

/**
 * A level already completed never earns again, even if its `levels` entry was reset (a malformed
 * field): the pass is still written, so the player's Continue enables, but with no XP, no streak
 * move and no second completion.
 */
function record(next: Progress, level: Level, xp: number, now: Date): Outcome {
  if (next.completedLevels.includes(level.id)) {
    return { progress: next, xpGained: 0, levelCompleted: false, badgeEarned: null };
  }
  return award(next, level, xp, now);
}

/**
 * Records a passed writing task. XP only the first time. Pure: returns a new Progress.
 * Throws for an unknown level or task id (a programming error). Does not check locks;
 * the UI guards locked levels.
 */
export function passTask(levels: Level[], p: Progress, levelId: string, taskId: string, now: Date): Outcome {
  const level = findLevel(levels, levelId);
  if (!level.tasks.some((t) => t.id === taskId)) {
    throw new Error(`Unknown task id "${taskId}" in level "${levelId}"`);
  }
  if (p.levels[levelId]?.tasksDone.includes(taskId)) return noChange(p);
  const next = cloneProgress(p);
  const state = next.levels[levelId] ?? { tasksDone: [], quizPassed: false };
  state.tasksDone.push(taskId);
  next.levels[levelId] = state;
  return record(next, level, XP.task, now);
}

/** Records a passed quiz. XP only the first time. Pure. Throws for an unknown level id; does not check locks. */
export function passQuiz(levels: Level[], p: Progress, levelId: string, now: Date): Outcome {
  const level = findLevel(levels, levelId);
  if (p.levels[levelId]?.quizPassed) return noChange(p);
  const next = cloneProgress(p);
  const state = next.levels[levelId] ?? { tasksDone: [], quizPassed: false };
  state.quizPassed = true;
  next.levels[levelId] = state;
  return record(next, level, XP.quiz, now);
}

/**
 * Records an expert-mode answer. Wrong answers and repeats change nothing.
 * The expert badge is earned once, when every item is done. Throws for an unknown item id.
 */
export function answerExpert(p: Progress, itemId: string, correct: boolean, expert: Expert, now: Date): Outcome {
  if (!expert.items.some((i) => i.id === itemId)) throw new Error(`Unknown expert item id "${itemId}"`);
  if (!correct || p.expertDone.includes(itemId)) return noChange(p);
  const next = cloneProgress(p);
  next.expertDone.push(itemId);
  next.xp += XP.expert;
  next.streak = bumpStreak(next.streak, now);
  let badgeEarned: Outcome['badgeEarned'] = null;
  if (expert.items.every((i) => next.expertDone.includes(i.id)) && !next.badges.includes(expert.badge.id)) {
    next.badges.push(expert.badge.id);
    badgeEarned = { id: expert.badge.id, name: expert.badge.name, reason: expert.badge.reason };
  }
  return { progress: next, xpGained: XP.expert, levelCompleted: false, badgeEarned };
}

/**
 * Adds every milestone badge in `earned` that is not yet held. Returns the first newly earned one
 * (MILESTONES order) as the badge to announce; all newly earned ids are stored in `badges`.
 */
function earnMilestones(next: Progress, earned: (m: Milestone) => boolean): Outcome['badgeEarned'] {
  let first: Outcome['badgeEarned'] = null;
  for (const m of MILESTONES) {
    if (!earned(m) || next.badges.includes(m.id)) continue;
    next.badges.push(m.id);
    first ??= { id: m.id, name: m.name, reason: m.reason };
  }
  return first;
}

/**
 * Records a passed challenge. XP only the first time; a repeat changes nothing (no XP, no streak move).
 * Throws for an id not in `all`. Milestones: `at: 5` once five challenges in `all` are done, `at: 'all'` once every
 * id in `all` is done. If one pass earns two badges, `badgeEarned` is the first in MILESTONES order and
 * both are added to `badges`. Pure; does not check locks.
 */
export function passChallenge(p: Progress, id: string, all: Challenge[], now: Date): Outcome {
  if (!all.some((c) => c.id === id)) throw new Error(`Unknown challenge id "${id}"`);
  if (p.challengesDone.includes(id)) return noChange(p);
  const next = cloneProgress(p);
  next.challengesDone.push(id);
  next.xp += XP.challenge;
  next.streak = bumpStreak(next.streak, now);
  // Only ids still in the content list count: an old save may hold ids of removed challenges.
  const doneNow = all.filter((c) => next.challengesDone.includes(c.id)).length;
  const badgeEarned = earnMilestones(next, (m) =>
    typeof m.at === 'number' ? doneNow >= m.at : m.at === 'all' && doneNow === all.length,
  );
  return { progress: next, xpGained: XP.challenge, levelCompleted: false, badgeEarned };
}

/**
 * Records a passed case study. XP only the first time; the first case passed earns 'badge-case-study'.
 * Case ids are not validated here: the page passes the id of a case it has loaded. Pure.
 */
export function passCase(p: Progress, id: string, now: Date): Outcome {
  if (p.casesDone.includes(id)) return noChange(p);
  const next = cloneProgress(p);
  next.casesDone.push(id);
  next.xp += XP.case;
  next.streak = bumpStreak(next.streak, now);
  const badgeEarned = earnMilestones(next, (m) => m.at === 'case');
  return { progress: next, xpGained: XP.case, levelCompleted: false, badgeEarned };
}
