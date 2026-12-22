import { describe, expect, it } from 'vitest'
import { loadChallenges, type PrioritiseChallenge, type SplitChallenge } from '../../content/challenges'
import {
  UNSORTED,
  answerPlacement,
  checkPriorities,
  moveCard,
  mustPoints,
  omitKey,
  startPlacement,
  wrongSlices,
  type Priority,
} from './rules'

const all = loadChallenges()
const split = all.find((c): c is SplitChallenge => c.kind === 'split')!
const prio = all.find((c): c is PrioritiseChallenge => c.kind === 'prioritise')!

describe('omitKey (parked item 6)', () => {
  it('returns a copy without the key and leaves the input alone', () => {
    const before = { a: 'x', b: 'y' }
    expect(omitKey(before, 'a')).toEqual({ b: 'y' })
    expect(before).toEqual({ a: 'x', b: 'y' })
  })
  it('returns the same object when the key is not there, so a state update can bail out', () => {
    const before = { a: 'x' }
    expect(omitKey(before, 'z')).toBe(before)
  })
})

describe('split rules', () => {
  it('starts with every card unsorted', () => {
    const p = startPlacement(split)
    expect(Object.keys(p).sort()).toEqual(split.cards.map((c) => c.id).sort())
    expect(Object.values(p).every((v) => v === UNSORTED)).toBe(true)
  })

  it('UNSORTED never collides with a slice id', () => {
    for (const c of all) if (c.kind === 'split') expect(c.slices.map((s) => s.id)).not.toContain(UNSORTED)
  })

  it('moveCard is pure and moves one card', () => {
    const p = startPlacement(split)
    const q = moveCard(p, split.cards[0].id, split.slices[1].id)
    expect(p[split.cards[0].id]).toBe(UNSORTED)
    expect(q[split.cards[0].id]).toBe(split.slices[1].id)
    expect(moveCard(q, split.cards[0].id, UNSORTED)).toEqual(p)
  })

  it('the answer placement has no wrong slices; order within a slice does not matter', () => {
    expect(wrongSlices(split, answerPlacement(split))).toEqual([])
  })

  it('flags only slices that hold a card belonging elsewhere', () => {
    const [a, b] = split.slices
    const fromA = split.answer[a.id][0]
    const p = moveCard(answerPlacement(split), fromA, b.id)
    // Slice a is only missing a card; slice b holds a foreign one.
    expect(wrongSlices(split, p)).toEqual([b.id])
  })
})

describe('prioritise rules', () => {
  const choose = (fill: Priority, over: Record<string, Priority> = {}) =>
    Object.fromEntries(prio.items.map((i) => [i.id, over[i.id] ?? fill])) as Record<string, Priority>

  it('sums the points of Must items only', () => {
    expect(mustPoints(prio, {})).toBe(0)
    const total = prio.items.reduce((n, i) => n + i.points, 0)
    expect(mustPoints(prio, choose('must'))).toBe(total)
    expect(mustPoints(prio, choose('should'))).toBe(0)
  })

  it('over capacity reports by how much (Review Focus 2)', () => {
    const total = prio.items.reduce((n, i) => n + i.points, 0)
    expect(checkPriorities(prio, choose('must'))).toEqual({ kind: 'over', by: total - prio.capacity })
  })

  it('a required item that is not Must is reported', () => {
    expect(checkPriorities(prio, choose('could'))).toEqual({ kind: 'missing' })
  })

  it('required Musts within capacity pass', () => {
    const musts = Object.fromEntries(prio.requiredMust.map((id) => [id, 'must' as Priority]))
    expect(checkPriorities(prio, choose('wont', musts))).toEqual({ kind: 'pass' })
  })
})
