import { describe, expect, it } from 'vitest'
import { findRepeats, normalizeStory } from './evaluate'

const d = (story: string) => ({ story, criteria: '' })

describe('normalizeStory', () => {
  it('lowercases, collapses whitespace and strips trailing punctuation', () => {
    expect(normalizeStory('  As a Saver,   I want X,\nso that Y.  ')).toBe('as a saver, i want x, so that y')
    expect(normalizeStory('As a saver, I want x, so that y!?')).toBe('as a saver, i want x, so that y')
  })
})

describe('findRepeats', () => {
  it('finds nothing when every story is different', () => {
    expect(findRepeats([d('As a a, I want b, so that c.'), d('As a d, I want e, so that f.')])).toEqual([])
  })
  it('names a later story that repeats an earlier one after normalizing', () => {
    const drafts = [d('As a a, I want b, so that c.'), d('As a x, I want y, so that z.'), d('as a A,  I want b, so that c')]
    expect(findRepeats(drafts)).toEqual([{ story: 3, of: 1 }])
  })
  it('points every repeat at the first story with that text', () => {
    const s = 'As a a, I want b, so that c.'
    expect(findRepeats([d(s), d(s), d(s)])).toEqual([
      { story: 2, of: 1 },
      { story: 3, of: 1 },
    ])
  })
  it('ignores blank stories', () => {
    expect(findRepeats([d(''), d('  '), d('As a a, I want b, so that c.')])).toEqual([])
  })
})
