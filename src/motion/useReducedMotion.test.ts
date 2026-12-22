import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useReducedMotion } from './useReducedMotion'

type Listener = () => void

function mockMedia(initial: boolean) {
  const listeners = new Set<Listener>()
  const mq = {
    matches: initial,
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
  }
  vi.stubGlobal('matchMedia', vi.fn(() => mq))
  return {
    set(next: boolean) {
      mq.matches = next
      listeners.forEach((l) => l())
    },
    count: () => listeners.size,
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('useReducedMotion', () => {
  it('reads the current preference', () => {
    mockMedia(true)
    expect(renderHook(() => useReducedMotion()).result.current).toBe(true)
  })

  it('is false when matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(renderHook(() => useReducedMotion()).result.current).toBe(false)
  })

  it('follows change events and cleans up its listener', () => {
    const media = mockMedia(false)
    const { result, unmount } = renderHook(() => useReducedMotion())
    expect(result.current).toBe(false)
    act(() => media.set(true))
    expect(result.current).toBe(true)
    unmount()
    expect(media.count()).toBe(0)
  })
})
