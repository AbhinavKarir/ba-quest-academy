import type { Level } from '../content/levels'
import type { Progress } from '../progress/store'

// The finished items a learner sends to the online board, named as scripts/board-keys.mjs and the
// database name them: a task is `levelId/taskId`, a quiz its level id, the rest their own id. The
// database decides the points from its allow-list (supabase/items.sql) and skips anything else.

export type BoardKind = 'task' | 'quiz' | 'expert' | 'challenge' | 'case'
export type BoardItem = { kind: BoardKind; id: string }

/** The same plain slugs the allow-list holds; anything else could never score, so it is not sent. */
const SLUG = /^[a-z0-9][a-z0-9-]*$/
const MAX_ID = 120

/** The allow-list key: `task:<levelId>/<taskId>`, `quiz:<levelId>`, `expert:<id>`, `challenge:<id>`, `case:<id>`. */
export const itemKey = (item: BoardItem) => `${item.kind}:${item.id}`

/**
 * Every item the save shows as finished, once each, sorted by key. Tasks and quizzes come from the
 * current levels only (an old save's unknown level or task is left out); expert items, challenges and
 * case studies are sent by id when it is a plain slug, and the database skips any it does not know.
 */
export function finishedItems(p: Progress, levels: Level[]): BoardItem[] {
  const items = new Map<string, BoardItem>()
  const add = (kind: BoardKind, id: string) => {
    const item = { kind, id }
    items.set(itemKey(item), item)
  }
  for (const level of levels) {
    const state = p.levels[level.id]
    if (!state) continue
    for (const task of level.tasks) {
      if (state.tasksDone.includes(task.id)) add('task', `${level.id}/${task.id}`)
    }
    if (state.quizPassed) add('quiz', level.id)
  }
  const plain = (id: string) => SLUG.test(id) && id.length <= MAX_ID
  for (const id of p.expertDone.filter(plain)) add('expert', id)
  for (const id of p.challengesDone.filter(plain)) add('challenge', id)
  for (const id of p.casesDone.filter(plain)) add('case', id)
  return [...items.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, item]) => item)
}

/** The items whose key is not in `synced`, in their original order. */
export function unsynced(items: BoardItem[], synced: readonly string[]): BoardItem[] {
  const done = new Set(synced)
  return items.filter((i) => !done.has(itemKey(i)))
}
