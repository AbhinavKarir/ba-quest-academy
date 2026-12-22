import { loadExpert, type Level } from '../../content/levels'
import { currentStreak, MILESTONES } from '../../progress/game'
import type { Progress } from '../../progress/store'

export type PersonalBest = {
  xp: number
  levelsDone: number
  levelsTotal: number
  streak: number
  badges: string[]
  challengesDone: number
  casesDone: number
  expertDone: number
}

/** Badge id to display name: one per level, the expert badge and the milestone badges. */
function badgeNames(levels: Level[]): Map<string, string> {
  const names = new Map<string, string>()
  for (const l of levels) names.set(l.badge.id, l.badge.name)
  const expert = loadExpert().badge
  names.set(expert.id, expert.name)
  for (const m of MILESTONES) names.set(m.id, m.name)
  return names
}

/**
 * The learner's own numbers, read from their save. Pure: no network, no account. Ids that are no longer
 * in the content (an old save) are not counted as done levels and have no badge name, so they are left out.
 */
export function personalBest(p: Progress, levels: Level[], now: Date): PersonalBest {
  const names = badgeNames(levels)
  return {
    xp: p.xp,
    levelsDone: levels.filter((l) => p.completedLevels.includes(l.id)).length,
    levelsTotal: levels.length,
    streak: currentStreak(p.streak, now),
    badges: p.badges.flatMap((id) => names.get(id) ?? []),
    challengesDone: p.challengesDone.length,
    casesDone: p.casesDone.length,
    expertDone: p.expertDone.length,
  }
}
