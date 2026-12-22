import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { __resetProgressMemoryForTests, defaultProgress, loadProgress, saveProgress } from './store'
import { useProgress } from './useProgress'

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
})

describe('useProgress', () => {
  it('reads saved progress', () => {
    saveProgress({ ...defaultProgress(), xp: 40 })
    const { result } = renderHook(() => useProgress())
    expect(result.current[0].xp).toBe(40)
  })

  it('saves an update and shows it', () => {
    const { result } = renderHook(() => useProgress())
    act(() => result.current[1]((p) => ({ ...p, xp: p.xp + 20 })))
    expect(result.current[0].xp).toBe(20)
    expect(loadProgress().xp).toBe(20)
  })

  it('applies the updater to the latest saved copy, not stale state', () => {
    const { result } = renderHook(() => useProgress())
    saveProgress({ ...defaultProgress(), xp: 100 }) // another tab or hook saved meanwhile, no event yet
    act(() => result.current[1]((p) => ({ ...p, xp: p.xp + 20 })))
    expect(loadProgress().xp).toBe(120)
  })

  it('keeps two hooks in step through the bqa:progress event', () => {
    const a = renderHook(() => useProgress())
    const b = renderHook(() => useProgress())
    act(() => a.result.current[1]((p) => ({ ...p, xp: 30 })))
    expect(b.result.current[0].xp).toBe(30)
  })

  it('re-reads on the window storage event', () => {
    const { result } = renderHook(() => useProgress())
    saveProgress({ ...defaultProgress(), xp: 55 })
    act(() => {
      window.dispatchEvent(new StorageEvent('storage'))
    })
    expect(result.current[0].xp).toBe(55)
  })

  it('stops listening after unmount', () => {
    const { result, unmount } = renderHook(() => useProgress())
    unmount()
    saveProgress({ ...defaultProgress(), xp: 9 })
    act(() => {
      window.dispatchEvent(new Event('bqa:progress'))
    })
    expect(result.current[0].xp).toBe(0)
  })
})
