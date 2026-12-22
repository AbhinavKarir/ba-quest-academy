import { describe, expect, it } from 'vitest'
import { loadExpert, loadLevels } from '../../content/levels'
import { defaultProgress } from '../../progress/store'
import { personalBest } from './personalBest'

const levels = loadLevels()
const now = new Date('2026-12-21T15:00:00Z')

describe('personalBest', () => {
  it('is all zeros on a default save, with the level total from content (7)', () => {
    expect(personalBest(defaultProgress(), levels, now)).toEqual({
      xp: 0,
      levelsDone: 0,
      levelsTotal: 7,
      streak: 0,
      badges: [],
      challengesDone: 0,
      casesDone: 0,
      expertDone: 0,
    })
  })

  it('counts a mid save and names badges from the content and milestone labels', () => {
    const p = {
      ...defaultProgress(),
      xp: 340,
      completedLevels: [levels[0]!.id, levels[1]!.id],
      badges: [levels[0]!.badge.id, 'badge-case-study', 'badge-challenger', loadExpert().badge.id],
      streak: { count: 4, lastDay: '2026-12-21' },
      challengesDone: ['a', 'b', 'c'],
      casesDone: ['x'],
      expertDone: ['e1', 'e2'],
    }
    const r = personalBest(p, levels, now)
    expect(r).toMatchObject({ xp: 340, levelsDone: 2, streak: 4, challengesDone: 3, casesDone: 1, expertDone: 2 })
    expect(r.badges).toEqual([levels[0]!.badge.name, 'Case closed', 'Challenger', 'Backlog detective'])
  })

  it('shows a lapsed streak as 0', () => {
    const p = { ...defaultProgress(), streak: { count: 9, lastDay: '2026-12-10' } }
    expect(personalBest(p, levels, now).streak).toBe(0)
  })

  it('ignores ids that are no longer in the content (old saves)', () => {
    const p = { ...defaultProgress(), completedLevels: ['gone', levels[0]!.id], badges: ['badge-gone'] }
    const r = personalBest(p, levels, now)
    expect(r.levelsDone).toBe(1)
    expect(r.badges).toEqual([])
  })
})
