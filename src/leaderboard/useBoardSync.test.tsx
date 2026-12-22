import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLevels } from '../content/levels'
import { PROGRESS_EVENT } from '../progress/useProgress'
import { __resetProgressMemoryForTests, defaultProgress, saveProgress } from '../progress/store'
import { BOARD_EVENT, __resetIdentityMemoryForTests, clearIdentity, loadIdentity, saveIdentity } from './identity'
import { __resetSyncForTests } from './sync'
import { useBoardSync } from './useBoardSync'

const [L1] = loadLevels()
const TOKEN = 'd'.repeat(64)
let fetchMock: ReturnType<typeof vi.fn>
let reply: () => unknown

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  __resetIdentityMemoryForTests()
  __resetSyncForTests()
  reply = () => ({ ok: true, added: 1, points: 20, skipped: 0 })
  vi.stubEnv('VITE_BOARD_URL', 'https://abc.supabase.co')
  vi.stubEnv('VITE_BOARD_KEY', 'sb_publishable_test')
  fetchMock = vi.fn(async () => {
    const body = reply()
    if (body instanceof Error) throw body
    return new Response(JSON.stringify(body), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const join = () =>
  saveIdentity({ token: TOKEN, nickname: 'Sam Lee', cls: null, joinedAt: '2027-01-13T17:00:00.000Z', synced: [], backfill: [], pending: false })

/** Step 1: the first task of level 1 is done; step 2: its quiz too. */
function finish(step: 1 | 2) {
  const p = defaultProgress()
  p.levels[L1.id] = { tasksDone: [L1.tasks[0].id], quizPassed: step === 2 }
  saveProgress(p)
  window.dispatchEvent(new Event(PROGRESS_EVENT))
}

const sentKeys = () =>
  fetchMock.mock.calls.flatMap(([, init]) =>
    (JSON.parse(String((init as RequestInit).body)).p_items as { kind: string; id: string }[]).map((i) => `${i.kind}:${i.id}`),
  )

describe('useBoardSync', () => {
  it('is off and sends nothing without config', async () => {
    vi.stubEnv('VITE_BOARD_KEY', '')
    join()
    const { result } = renderHook(() => useBoardSync())
    act(() => finish(1))
    expect(result.current.status).toBe('off')
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('is off and sends nothing before joining', async () => {
    const { result } = renderHook(() => useBoardSync())
    act(() => finish(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(result.current.status).toBe('off')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('submits after a progress change, once per item', async () => {
    join()
    const { result } = renderHook(() => useBoardSync())
    expect(result.current.status).toBe('idle')
    act(() => finish(1))
    await waitFor(() => expect(loadIdentity()?.synced).toEqual([`task:${L1.id}/${L1.tasks[0].id}`]))
    act(() => finish(1))
    act(() => finish(2))
    await waitFor(() => expect(loadIdentity()?.synced).toHaveLength(2))
    await waitFor(() => expect(result.current.status).toBe('idle'))
    expect(sentKeys()).toEqual([`task:${L1.id}/${L1.tasks[0].id}`, `quiz:${L1.id}`])
  })

  it('shows offline after a failure and retries when the window comes back online', async () => {
    join()
    reply = () => new Error('Failed to fetch')
    const { result } = renderHook(() => useBoardSync())
    act(() => finish(1))
    await waitFor(() => expect(result.current.status).toBe('offline'))
    expect(loadIdentity()?.synced).toEqual([])

    reply = () => ({ ok: true, added: 1, points: 20, skipped: 0 })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(result.current.status).toBe('idle'))
    expect(loadIdentity()?.synced).toEqual([`task:${L1.id}/${L1.tasks[0].id}`])
  })

  it('shows slow-down when the server asks', async () => {
    join()
    reply = () => ({ ok: false, reason: 'slow-down' })
    const { result } = renderHook(() => useBoardSync())
    act(() => finish(1))
    await waitFor(() => expect(result.current.status).toBe('slow-down'))
  })

  it('syncs on mount, follows joining and leaving through the board event, and stops after leaving', async () => {
    finish(1)
    const { result } = renderHook(() => useBoardSync())
    expect(result.current.status).toBe('off')
    act(() => {
      join()
      window.dispatchEvent(new Event(BOARD_EVENT))
    })
    await waitFor(() => expect(loadIdentity()?.synced).toHaveLength(1))
    await waitFor(() => expect(result.current.status).toBe('idle'))

    act(() => {
      clearIdentity()
      window.dispatchEvent(new Event(BOARD_EVENT))
    })
    await waitFor(() => expect(result.current.status).toBe('off'))
    const calls = fetchMock.mock.calls.length
    act(() => finish(2))
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchMock.mock.calls.length).toBe(calls)
  })

  it('stops listening when unmounted', async () => {
    join()
    const { unmount } = renderHook(() => useBoardSync())
    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled())
    unmount()
    act(() => finish(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
