import { act, render } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRAFT_SAVE_MS, loadDraft, pruneDrafts, useDraftAutosave, type Draft } from './drafts'
import { __resetProgressMemoryForTests, defaultProgress, loadProgress, PROGRESS_KEY, saveProgress } from './store'

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

const EMPTY: Draft = { story: '', criteria: '' }

let setDrafts!: (d: Record<string, Draft>) => void
let clearKeys!: (keys: string[]) => void

function Editor({ initial, defaults }: { initial: Record<string, Draft>; defaults: Record<string, Draft> }) {
  const [drafts, set] = useState(initial)
  const { clear } = useDraftAutosave(drafts, defaults)
  useEffect(() => {
    setDrafts = set
    clearKeys = clear
  }, [clear])
  return null
}

describe('drafts', () => {
  it('loadDraft gives undefined when nothing is saved', () => {
    expect(loadDraft('lab')).toBeUndefined()
  })

  it('saves a changed draft after a short pause, not on every keystroke', () => {
    render(<Editor initial={{ lab: EMPTY }} defaults={{ lab: EMPTY }} />)
    act(() => setDrafts({ lab: { story: 'As a', criteria: '' } }))
    expect(loadDraft('lab')).toBeUndefined()
    act(() => vi.advanceTimersByTime(DRAFT_SAVE_MS))
    expect(loadDraft('lab')).toEqual({ story: 'As a', criteria: '' })
  })

  it('saves at once when the editor goes away (navigating to another page)', () => {
    const { unmount } = render(<Editor initial={{ lab: EMPTY }} defaults={{ lab: EMPTY }} />)
    act(() => setDrafts({ lab: { story: 'As a saver', criteria: 'Given' } }))
    unmount()
    expect(loadDraft('lab')).toEqual({ story: 'As a saver', criteria: 'Given' })
  })

  it('saves at once on pagehide (reload or closing the tab)', () => {
    render(<Editor initial={{ lab: EMPTY }} defaults={{ lab: EMPTY }} />)
    act(() => setDrafts({ lab: { story: 'As a saver', criteria: '' } }))
    window.dispatchEvent(new Event('pagehide'))
    expect(loadDraft('lab')).toEqual({ story: 'As a saver', criteria: '' })
  })

  it('a draft back at its starting text is removed, not stored', () => {
    const starter = { story: 'As a user, I want stuff', criteria: '' }
    saveProgress({ ...defaultProgress(), drafts: { t1: { story: 'mine', criteria: '' } } })
    render(<Editor initial={{ t1: { story: 'mine', criteria: '' } }} defaults={{ t1: starter }} />)
    act(() => setDrafts({ t1: starter }))
    act(() => vi.advanceTimersByTime(DRAFT_SAVE_MS))
    expect(loadDraft('t1')).toBeUndefined()
  })

  it('clear removes the named drafts now and drops a pending save for them', () => {
    render(<Editor initial={{ a: EMPTY, b: EMPTY }} defaults={{ a: EMPTY, b: EMPTY }} />)
    act(() => setDrafts({ a: { story: 'one', criteria: '' }, b: { story: 'two', criteria: '' } }))
    act(() => clearKeys(['a']))
    act(() => vi.advanceTimersByTime(DRAFT_SAVE_MS * 2))
    expect(loadDraft('a')).toBeUndefined()
    expect(loadDraft('b')).toEqual({ story: 'two', criteria: '' })
  })

  it('a cleared draft stays cleared when another draft on the page changes (round 1)', () => {
    render(<Editor initial={{ a: EMPTY, b: EMPTY }} defaults={{ a: EMPTY, b: EMPTY }} />)
    act(() => setDrafts({ a: { story: 'one', criteria: '' }, b: EMPTY }))
    act(() => vi.advanceTimersByTime(DRAFT_SAVE_MS))
    expect(loadDraft('a')).toEqual({ story: 'one', criteria: '' })
    act(() => clearKeys(['a']))
    act(() => setDrafts({ a: { story: 'one', criteria: '' }, b: { story: 'two', criteria: '' } }))
    act(() => vi.advanceTimersByTime(DRAFT_SAVE_MS))
    expect(loadDraft('a')).toBeUndefined()
    expect(loadDraft('b')).toEqual({ story: 'two', criteria: '' })
    // Its own edit saves it again.
    act(() => setDrafts({ a: { story: 'one more', criteria: '' }, b: { story: 'two', criteria: '' } }))
    act(() => vi.advanceTimersByTime(DRAFT_SAVE_MS))
    expect(loadDraft('a')).toEqual({ story: 'one more', criteria: '' })
  })

  it('keeps the rest of the save when it writes', () => {
    saveProgress({ ...defaultProgress(), xp: 45, badges: ['x'] })
    render(<Editor initial={{ lab: EMPTY }} defaults={{ lab: EMPTY }} />)
    act(() => setDrafts({ lab: { story: 'As a', criteria: '' } }))
    act(() => vi.advanceTimersByTime(DRAFT_SAVE_MS))
    const p = loadProgress()
    expect(p.xp).toBe(45)
    expect(p.badges).toEqual(['x'])
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY)!).drafts.lab.story).toBe('As a')
  })
})

describe('pruneDrafts (round 1)', () => {
  it('drops keys with the prefix that are not in the valid list, and leaves other prefixes alone', () => {
    const d = { story: 'x', criteria: '' }
    saveProgress({ ...defaultProgress(), xp: 5, drafts: { 'task:a:1': d, 'task:gone:1': d, 'case:c:1': d, lab: d } })
    pruneDrafts('task:', ['task:a:1', 'task:a:2'])
    expect(Object.keys(loadProgress().drafts).sort()).toEqual(['case:c:1', 'lab', 'task:a:1'])
    expect(loadProgress().xp).toBe(5)
  })

  it('writes nothing when nothing is stale', () => {
    saveProgress({ ...defaultProgress(), drafts: { 'task:a:1': { story: 'x', criteria: '' } } })
    const before = localStorage.getItem(PROGRESS_KEY)
    localStorage.setItem(PROGRESS_KEY, before!)
    pruneDrafts('task:', ['task:a:1'])
    expect(localStorage.getItem(PROGRESS_KEY)).toBe(before)
  })
})
