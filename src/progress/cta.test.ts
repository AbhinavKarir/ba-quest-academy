import { describe, expect, it } from 'vitest'
import { loadLevels } from '../content/levels'
import { ctaFor } from './cta'
import { defaultProgress } from './store'

const levels = loadLevels()

describe('ctaFor', () => {
  it('starts Level 1 with no progress', () => {
    expect(ctaFor(levels, defaultProgress())).toEqual({ label: 'Start Level 1', href: '#/levels/the-card' })
  })
  it('continues Level 1 when only a task state exists', () => {
    const p = { ...defaultProgress(), levels: { 'the-card': { tasksDone: ['t1'], quizPassed: false } } }
    expect(ctaFor(levels, p).label).toBe('Continue Level 1')
  })
  it('continues the next level after one is done', () => {
    const p = { ...defaultProgress(), completedLevels: ['the-card'] }
    expect(ctaFor(levels, p)).toEqual({ label: 'Continue Level 2', href: '#/levels/the-why' })
  })
  it('offers a review when every level is done', () => {
    const p = { ...defaultProgress(), completedLevels: levels.map((l) => l.id) }
    expect(ctaFor(levels, p)).toEqual({ label: 'Review the levels', href: '#/levels' })
  })
})
