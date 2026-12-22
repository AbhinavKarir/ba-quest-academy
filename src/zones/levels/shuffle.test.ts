import { describe, expect, it } from 'vitest'
import { shuffle } from './shuffle'

describe('shuffle', () => {
  it('returns a new array and leaves the input untouched', () => {
    const input = [1, 2, 3, 4]
    const out = shuffle(input, () => 0.3)
    expect(out).not.toBe(input)
    expect(input).toEqual([1, 2, 3, 4])
  })

  it('keeps every item exactly once', () => {
    const out = shuffle(['a', 'b', 'c', 'd', 'e'], () => 0.7)
    expect([...out].sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('is deterministic for a given rand (rand=0 gives b, c, a)', () => {
    expect(shuffle(['a', 'b', 'c'], () => 0)).toEqual(['b', 'c', 'a'])
  })

  it('handles empty and single-item arrays', () => {
    expect(shuffle([])).toEqual([])
    expect(shuffle(['x'])).toEqual(['x'])
  })

  it('uses Math.random by default', () => {
    const out = shuffle([1, 2, 3])
    expect([...out].sort()).toEqual([1, 2, 3])
  })
})
