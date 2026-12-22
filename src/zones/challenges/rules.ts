import type { PrioritiseChallenge, SplitChallenge } from '../../content/challenges'

// ---------- Split the epic ----------

/** The place a card starts in. Not a valid slice id in content (a test checks). */
export const UNSORTED = 'unsorted'

/** Where each card sits: card id to slice id, or UNSORTED. */
export type Placement = Record<string, string>

export function startPlacement(c: SplitChallenge): Placement {
  return Object.fromEntries(c.cards.map((card) => [card.id, UNSORTED]))
}

/** Moves one card. Pure: the select and the drop both go through here, so they give the same state. */
export function moveCard(p: Placement, cardId: string, place: string): Placement {
  return { ...p, [cardId]: place }
}

/** A copy of `record` without `key`; the same object when the key is absent. No unused bindings. */
export function omitKey<V>(record: Record<string, V>, key: string): Record<string, V> {
  if (!Object.hasOwn(record, key)) return record
  const copy = { ...record }
  delete copy[key]
  return copy
}

export function answerPlacement(c: SplitChallenge): Placement {
  const p = startPlacement(c)
  for (const [sliceId, ids] of Object.entries(c.answer)) for (const id of ids) p[id] = sliceId
  return p
}

/** Slices holding at least one card that belongs elsewhere, in slice order. Order within a slice does not matter. */
export function wrongSlices(c: SplitChallenge, p: Placement): string[] {
  return c.slices
    .filter((s) => c.cards.some((card) => p[card.id] === s.id && !c.answer[s.id]?.includes(card.id)))
    .map((s) => s.id)
}

// ---------- Prioritise the backlog ----------

export type Priority = 'must' | 'should' | 'could' | 'wont'

export const PRIORITIES: { id: Priority; label: string }[] = [
  { id: 'must', label: 'Must' },
  { id: 'should', label: 'Should' },
  { id: 'could', label: 'Could' },
  { id: 'wont', label: 'Won’t' },
]

export function mustPoints(c: PrioritiseChallenge, choices: Partial<Record<string, Priority>>): number {
  return c.items.reduce((n, i) => (choices[i.id] === 'must' ? n + i.points : n), 0)
}

export type PrioritiseResult = { kind: 'over'; by: number } | { kind: 'missing' } | { kind: 'pass' }

/** Over capacity is reported first (with by how much), then a required item that is not Must. */
export function checkPriorities(
  c: PrioritiseChallenge,
  choices: Partial<Record<string, Priority>>,
): PrioritiseResult {
  const sum = mustPoints(c, choices)
  if (sum > c.capacity) return { kind: 'over', by: sum - c.capacity }
  if (c.requiredMust.some((id) => choices[id] !== 'must')) return { kind: 'missing' }
  return { kind: 'pass' }
}
