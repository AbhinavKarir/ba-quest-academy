import { checkCriteria, criteriaGate } from '../../coach/checkCriteria'
import { checkStory } from '../../coach/checkStory'
import { checkFit, type Expect } from '../../coach/fit'
import { foldQuotes } from '../../coach/normalize'
import { passes } from '../../coach/summary'
import type { Finding } from '../../coach/types'

export type CaseDraft = { story: string; criteria: string }

export type Evaluation = {
  /** Everything the coach found in this draft (story and criteria). */
  live: Finding[]
  /** Rule ids that block a pass here: the criteria findings while no criterion is sound. */
  blocking: string[]
  /** Both boxes filled, the story passes the coach and at least one criterion is sound. */
  ok: boolean
  /** The story box on its own: filled and passing the coach. */
  storyOk: boolean
  /** The criteria box on its own: filled, at least one well-formed criterion, nothing left to fix. */
  criteriaOk: boolean
  blank: boolean
}

/**
 * One case editor's verdict, with the same rules as a lesson task with criteria:
 * nothing firm or likely left in the story or criteria, at least one sound criterion, and both about
 * the case (`expect`).
 */
export function evaluateDraft(draft: CaseDraft, expect?: Expect): Evaluation {
  const story = draft.story.trim()
  const criteria = draft.criteria.trim()
  const blocking = criteriaGate(criteria)
  const storyFindings = checkStory(story, { template: 'connextra-with-ends' })
  storyFindings.push(...checkFit(story, expect?.story, storyFindings))
  const critFindings = checkCriteria(criteria)
  critFindings.push(...checkFit(criteria, expect?.criteria, critFindings, blocking))
  const live = [...storyFindings, ...critFindings]
  const storyOk = story !== '' && passes(storyFindings, blocking)
  const criteriaOk = criteria !== '' && blocking.length === 0 && passes(critFindings, blocking)
  return { live, blocking, ok: storyOk && criteriaOk, storyOk, criteriaOk, blank: story === '' && criteria === '' }
}

/**
 * Story text for comparing stories: curly quotes folded to straight, lowercase, whitespace
 * collapsed, trailing punctuation dropped.
 */
export function normalizeStory(story: string): string {
  return foldQuotes(story)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.,;:!?]+$/, '')
}

export type Repeat = { story: number; of: number }

/** Each non-blank story (1-based) whose normalized text matches an earlier story's, with the first such story. */
export function findRepeats(drafts: CaseDraft[]): Repeat[] {
  const first = new Map<string, number>()
  const out: Repeat[] = []
  drafts.forEach((d, i) => {
    const key = normalizeStory(d.story)
    if (key === '') return
    const earlier = first.get(key)
    if (earlier === undefined) first.set(key, i + 1)
    else out.push({ story: i + 1, of: earlier })
  })
  return out
}
