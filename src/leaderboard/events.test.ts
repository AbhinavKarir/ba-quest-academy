// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { itemKey as referenceKey } from '../../scripts/board-keys.mjs'
import { loadCases } from '../content/cases'
import { loadChallenges } from '../content/challenges'
import { loadExpert, loadLevels } from '../content/levels'
import { defaultProgress, type Progress } from '../progress/store'
import { finishedItems, itemKey, unsynced } from './events'

const levels = loadLevels()

/** The allow-list keys in the generated supabase/items.sql. */
function allowList(): string[] {
  const sql = readFileSync(new URL('../../supabase/items.sql', import.meta.url), 'utf8')
  const insert = sql.slice(sql.indexOf('insert into public.items'), sql.indexOf('on conflict'))
  return [...insert.matchAll(/\('([a-z]+:[^']+)', '([a-z]+)', \d+\)/g)].map((m) => m[1])
}

/** A save where every item in content/ is finished. */
function everythingDone(): Progress {
  const p = defaultProgress()
  for (const l of levels) p.levels[l.id] = { tasksDone: l.tasks.map((t) => t.id), quizPassed: true }
  p.completedLevels = levels.map((l) => l.id)
  p.expertDone = loadExpert().items.map((i) => i.id)
  p.challengesDone = loadChallenges().map((c) => c.id)
  p.casesDone = loadCases().map((c) => c.id)
  return p
}

describe('finishedItems', () => {
  it('is empty for a new learner', () => {
    expect(finishedItems(defaultProgress(), levels)).toEqual([])
  })

  it('yields exactly the allow-list in supabase/items.sql when everything is finished', () => {
    const keys = finishedItems(everythingDone(), levels).map(itemKey)
    const allowed = allowList()
    expect(allowed.length).toBeGreaterThan(30)
    expect(new Set(keys).size).toBe(keys.length)
    expect([...keys].sort()).toEqual([...allowed].sort())
  })

  it('names items as the database expects: a task as levelId/taskId, a quiz as its level id', () => {
    const [first] = levels
    const p = defaultProgress()
    p.levels[first.id] = { tasksDone: [first.tasks[0].id], quizPassed: true }
    p.expertDone = ['statement']
    p.challengesDone = ['stub-reason']
    p.casesDone = ['open-banking-consent']
    const items = finishedItems(p, levels)
    expect(items).toEqual(
      expect.arrayContaining([
        { kind: 'task', id: `${first.id}/${first.tasks[0].id}` },
        { kind: 'quiz', id: first.id },
        { kind: 'expert', id: 'statement' },
        { kind: 'challenge', id: 'stub-reason' },
        { kind: 'case', id: 'open-banking-consent' },
      ]),
    )
    expect(items).toHaveLength(5)
    for (const i of items) expect(itemKey(i)).toBe(referenceKey(i.kind, i.id))
  })

  it('leaves out an unpassed quiz, unknown levels and tasks, repeats and ids that are not plain slugs', () => {
    const [first] = levels
    const p = defaultProgress()
    p.levels[first.id] = { tasksDone: [first.tasks[0].id, first.tasks[0].id, 'no-such-task'], quizPassed: false }
    p.levels['no-such-level'] = { tasksDone: ['t1'], quizPassed: true }
    p.expertDone = ['statement', 'statement', 'Bad Id', '', 'x'.repeat(121)]
    p.challengesDone = ["it's", 'stub-reason']
    p.casesDone = ['../case']
    expect(finishedItems(p, levels).map(itemKey).sort()).toEqual(
      ['challenge:stub-reason', 'expert:statement', `task:${first.id}/${first.tasks[0].id}`].sort(),
    )
  })

  it('returns the items in a stable order', () => {
    const p = everythingDone()
    const shuffled = { ...p, challengesDone: [...p.challengesDone].reverse() }
    expect(finishedItems(shuffled, levels)).toEqual(finishedItems(p, levels))
  })
})

describe('unsynced', () => {
  it('keeps only items whose key is not yet synced', () => {
    const items = [
      { kind: 'quiz', id: 'the-card' },
      { kind: 'expert', id: 'statement' },
      { kind: 'task', id: 'the-card/write-balance-story' },
    ] as const
    expect(unsynced([...items], ['quiz:the-card', 'task:the-card/write-balance-story', 'case:gone'])).toEqual([
      { kind: 'expert', id: 'statement' },
    ])
    expect(unsynced([...items], [])).toEqual([...items])
  })
})
