import { checkCriteria, wellFormedCriteria } from '../../coach/checkCriteria'
import { checkStory } from '../../coach/checkStory'
import { foldQuotes } from '../../coach/normalize'
import { passes } from '../../coach/summary'
import type { Finding } from '../../coach/types'

export type CaseDraft = { story: string; criteria: string }

export type Evaluation = {
  /** Everything the coach found in this draft (story and criteria). */
  live: Finding[]
  /** Rule ids that block a pass here: the criteria structure while no criterion is well formed. */
  blocking: string[]
  /** Both boxes filled, the story passes the coach and at least one criterion is well formed. */
  ok: boolean
  /** The story box on its own: filled and passing the coach. */
  storyOk: boolean
  /** The criteria box on its own: filled, at least one well-formed criterion, nothing left to fix. */
  criteriaOk: boolean
  blank: boolean
}

/**
 * One case editor's verdict, with the same rules as a lesson task with criteria:
 * nothing firm or likely left in the story or criteria, and at least one well-formed criterion.
 */
export function evaluateDraft(draft: CaseDraft): Evaluation {
  const story = draft.story.trim()
  const criteria = draft.criteria.trim()
  const storyFindings = checkStory(story, { template: 'connextra-with-ends' })
  const critFindings = checkCriteria(criteria)
  const live = [...storyFindings, ...critFindings]
  const blocking = wellFormedCriteria(criteria) === 0 ? ['ac-structure', 'ac-missing'] : []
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
