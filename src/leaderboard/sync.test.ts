import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLevels } from '../content/levels'
import { __resetProgressMemoryForTests, defaultProgress, saveProgress, type Progress } from '../progress/store'
import { itemKey, type BoardItem } from './events'
import {
  BOARD_EVENT,
  BOARD_STORAGE_KEY,
  __resetIdentityMemoryForTests,
  loadIdentity,
  saveIdentity,
  type Identity,
} from './identity'
import {
  BACKFILL_CHUNK,
  OFFLINE_QUIET_MS,
  SLOW_DOWN_QUIET_MS,
  SUBMIT_CHUNK,
  __resetSyncForTests,
  endBackOff,
  forgetOnThisDevice,
  joinAndBackfill,
  leaveBoard,
  renameOnBoard,
  subscribeSync,
  syncNow,
  syncStatus,
} from './sync'

vi.mock('../content/levels', async (importOriginal) => {
  const real = await importOriginal<typeof import('../content/levels')>()
  return { ...real, loadLevels: vi.fn(real.loadLevels) }
})

const levels = loadLevels()
const [L1] = levels
const TOKEN = 'c'.repeat(64)
const OTHER = 'e'.repeat(64)

type Submit = { items: BoardItem[]; backfill: boolean; token: string }
type Body = Record<string, unknown>
type Handler = (fn: string, body: Body) => unknown | Promise<unknown>
let handler: Handler
let submits: Submit[]
let calls: { fn: string; body: Body }[]
const fns = () => calls.map((c) => c.fn)

const ok = (body: Body) => {
  const items = body.p_items as BoardItem[]
  return { ok: true, added: items.length, points: 0, skipped: 0 }
}

/** A board that remembers who joined: a repeated join with a known token is "already-joined". */
function fakeBoard(opts: { loseFirstJoinReply?: boolean } = {}): Handler {
  const players = new Set<string>()
  let lost = 0
  return (fn, body) => {
    if (fn === 'board_join') {
      const token = body.p_token as string
      if (players.has(token)) return { ok: false, reason: 'already-joined' }
      players.add(token)
      if (opts.loseFirstJoinReply && lost++ === 0) throw new Error('timed out after the server committed')
      return { ok: true, nickname: String(body.p_nickname).trim() }
    }
    if (fn === 'board_submit') return ok(body)
    if (fn === 'board_leave') {
      players.delete(body.p_token as string)
      return { ok: true }
    }
    return { ok: true }
  }
}

const later = (ms: number) => vi.setSystemTime(Date.now() + ms)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-13T17:00:00Z'))
  localStorage.clear()
  __resetProgressMemoryForTests()
  __resetIdentityMemoryForTests()
  __resetSyncForTests()
  submits = []
  calls = []
  handler = fakeBoard()
  vi.stubEnv('VITE_BOARD_URL', 'https://abc.supabase.co')
  vi.stubEnv('VITE_BOARD_KEY', 'sb_publishable_test')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const fn = url.split('/').pop()!
      const body = JSON.parse(String(init.body)) as Body
      calls.push({ fn, body })
      if (fn === 'board_submit') {
        submits.push({ items: body.p_items as BoardItem[], backfill: body.p_backfill as boolean, token: body.p_token as string })
      }
      const res = await handler(fn, body)
      return new Response(JSON.stringify(res), { status: 200 })
    }),
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function progressWith(edit: (p: Progress) => void): Progress {
  const p = defaultProgress()
  edit(p)
  saveProgress(p)
  return p
}

const oneTaskDone = () => progressWith((p) => (p.levels[L1.id] = { tasksDone: [L1.tasks[0].id], quizPassed: false }))
const TASK_KEY = () => `task:${L1.id}/${L1.tasks[0].id}`

function joined(extra: Partial<Identity> = {}): Identity {
  const id: Identity = {
    token: TOKEN,
    nickname: 'Sam Lee',
    cls: null,
    joinedAt: '2027-01-13T17:00:00.000Z',
    synced: [],
    backfill: [],
    pending: false,
    ...extra,
  }
  saveIdentity(id)
  return id
}

const fakeChallenges = (n: number, prefix = 'zz') => Array.from({ length: n }, (_, i) => `${prefix}-${i}`)

function boardEvents(): { count: () => number; stop: () => void } {
  let n = 0
  const listener = () => n++
  window.addEventListener(BOARD_EVENT, listener)
  return { count: () => n, stop: () => window.removeEventListener(BOARD_EVENT, listener) }
}

describe('syncNow', () => {
  it('is off and sends nothing when the board is switched off or the learner has not joined', async () => {
    oneTaskDone()
    expect(await syncNow()).toBe('off')
    joined()
    vi.stubEnv('VITE_BOARD_URL', '')
    expect(await syncNow()).toBe('off')
    expect(fns()).toEqual([])
  })

  it('submits unsynced items once, as normal events, and marks them synced', async () => {
    oneTaskDone()
    joined()
    expect(await syncNow()).toBe('idle')
    expect(submits).toEqual([{ token: TOKEN, backfill: false, items: [{ kind: 'task', id: `${L1.id}/${L1.tasks[0].id}` }] }])
    expect(loadIdentity()?.synced).toEqual([TASK_KEY()])
    expect(await syncNow()).toBe('idle')
    expect(submits).toHaveLength(1)
  })

  it('does not mark anything synced when the server fails, and retries the same items after the quiet time', async () => {
    oneTaskDone()
    joined()
    handler = () => {
      throw new Error('down')
    }
    expect(await syncNow()).toBe('offline')
    expect(loadIdentity()?.synced).toEqual([])

    later(OFFLINE_QUIET_MS)
    handler = () => ({ ok: false, reason: 'slow-down' })
    expect(await syncNow()).toBe('slow-down')
    expect(loadIdentity()?.synced).toEqual([])

    later(SLOW_DOWN_QUIET_MS)
    handler = (_fn, body) => ok(body)
    expect(await syncNow()).toBe('idle')
    expect(submits.map((s) => s.items.map(itemKey))).toEqual([[TASK_KEY()], [TASK_KEY()], [TASK_KEY()]])
    expect(loadIdentity()?.synced).toEqual([TASK_KEY()])
    expect(await syncNow()).toBe('idle')
    expect(submits).toHaveLength(3)
  })

  it('treats a 500 or a bad reply as offline', async () => {
    oneTaskDone()
    joined()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500 })))
    expect(await syncNow()).toBe('offline')
    expect(loadIdentity()?.synced).toEqual([])
  })

  it('sends items finished before joining as backfill (in chunks of 200), then the rest as normal events', async () => {
    const before = fakeChallenges(250, 'old')
    progressWith((p) => {
      p.levels[L1.id] = { tasksDone: [L1.tasks[0].id], quizPassed: false }
      p.challengesDone = [...before, ...fakeChallenges(70, 'new')]
    })
    joined({ backfill: [TASK_KEY(), ...before.map((id) => `challenge:${id}`)] })
    expect(await syncNow()).toBe('idle')
    expect(submits.map((s) => [s.backfill, s.items.length])).toEqual([
      [true, 200],
      [true, 51],
      [false, 60],
      [false, 10],
    ])
    expect(BACKFILL_CHUNK).toBe(200)
    expect(SUBMIT_CHUNK).toBe(60)
    const backfilled = submits.filter((s) => s.backfill).flatMap((s) => s.items.map(itemKey))
    expect(backfilled).toContain(TASK_KEY())
    expect(backfilled.some((k) => k.startsWith('challenge:new-'))).toBe(false)
    const id = loadIdentity()!
    expect(id.synced).toHaveLength(321)
    expect(id.backfill).toEqual([])
  })

  it('keeps the unconfirmed backfill when a backfill chunk fails, and sends it as backfill next time', async () => {
    const before = fakeChallenges(250, 'old')
    progressWith((p) => (p.challengesDone = before))
    joined({ backfill: before.map((id) => `challenge:${id}`) })
    let n = 0
    handler = (_fn, body) => (++n === 2 ? { ok: false, reason: 'busy-ish' } : ok(body))
    expect(await syncNow()).toBe('offline')
    expect(loadIdentity()?.synced).toHaveLength(200)
    expect(loadIdentity()?.backfill).toHaveLength(50)

    later(OFFLINE_QUIET_MS)
    expect(await syncNow()).toBe('idle')
    const third = submits[2]
    expect(third.backfill).toBe(true)
    expect(third.items).toHaveLength(50)
    expect(submits).toHaveLength(3)
    expect(submits.filter((s) => !s.backfill)).toEqual([])
    expect(loadIdentity()?.backfill).toEqual([])
  })

  it('treats every unconfirmed item as backfill when the stored backfill list is unreadable', async () => {
    progressWith((p) => {
      p.levels[L1.id] = { tasksDone: [L1.tasks[0].id], quizPassed: true }
    })
    joined()
    const raw = JSON.parse(localStorage.getItem(BOARD_STORAGE_KEY)!)
    localStorage.setItem(BOARD_STORAGE_KEY, JSON.stringify({ ...raw, backfill: 'damaged' }))
    expect(loadIdentity()?.backfill).toBeNull()

    expect(await syncNow()).toBe('idle')
    expect(submits.map((s) => [s.backfill, s.items.map(itemKey).sort()])).toEqual([[true, [`quiz:${L1.id}`, TASK_KEY()].sort()]])
    expect(loadIdentity()?.backfill).toEqual([])

    // Items finished afterwards count normally again.
    progressWith((p) => {
      p.levels[L1.id] = { tasksDone: [L1.tasks[0].id], quizPassed: true }
      p.challengesDone = ['stub-reason']
    })
    expect(await syncNow()).toBe('idle')
    expect(submits[1]).toMatchObject({ backfill: false, items: [{ kind: 'challenge', id: 'stub-reason' }] })
  })

  it('keeps what was confirmed when a later chunk fails, and sends only the rest next time', async () => {
    progressWith((p) => (p.challengesDone = fakeChallenges(130)))
    joined()
    let n = 0
    handler = (_fn, body) => (++n === 2 ? { ok: false, reason: 'slow-down' } : ok(body))
    expect(await syncNow()).toBe('slow-down')
    expect(loadIdentity()?.synced).toHaveLength(60)
    later(SLOW_DOWN_QUIET_MS)
    expect(await syncNow()).toBe('idle')
    const sent = submits.flatMap((s) => s.items.map(itemKey))
    const sentTwice = sent.filter((k, i) => sent.indexOf(k) !== i)
    // The 60 that failed once are sent again; nothing that was confirmed is sent twice.
    expect(sentTwice).toHaveLength(60)
    expect(new Set(sentTwice).size).toBe(60)
    expect(submits[0].items.map(itemKey).some((k) => sentTwice.includes(k))).toBe(false)
    expect(loadIdentity()?.synced).toHaveLength(130)
  })

  it.each(['not-joined', 'token'])('forgets the identity and stops when the server says %s', async (reason) => {
    oneTaskDone()
    joined()
    const events = boardEvents()
    handler = () => ({ ok: false, reason })
    expect(await syncNow()).toBe('off')
    events.stop()
    expect(loadIdentity()).toBeNull()
    expect(events.count()).toBe(1)
    expect(await syncNow()).toBe('off')
    expect(submits).toHaveLength(1)
  })

  it('runs one sync at a time: calls during a run wait for it and then sync once more', async () => {
    oneTaskDone()
    joined()
    let release!: () => void
    handler = async (_fn, body) => {
      await new Promise<void>((r) => (release = r))
      return ok(body)
    }
    const first = syncNow()
    const second = syncNow()
    const third = syncNow()
    await vi.waitFor(() => expect(submits).toHaveLength(1))
    release()
    expect(await first).toBe('idle')
    expect(await second).toBe('idle')
    expect(await third).toBe('idle')
    expect(submits).toHaveLength(1)
  })

  it('does not save synced keys onto an identity that changed while the request was out', async () => {
    oneTaskDone()
    joined()
    handler = (_fn, body) => {
      localStorage.clear()
      __resetIdentityMemoryForTests()
      return ok(body)
    }
    expect(await syncNow()).toBe('off')
    expect(loadIdentity()).toBeNull()
  })

  it('reports its status to subscribers and never throws', async () => {
    oneTaskDone()
    joined()
    const seen: string[] = []
    const stop = subscribeSync((s) => seen.push(s))
    await syncNow()
    stop()
    expect(seen).toEqual(['syncing', 'idle'])
    expect(syncStatus()).toBe('idle')
    localStorage.setItem('bqa.progress.v1', '{broken')
    __resetProgressMemoryForTests()
    await expect(syncNow()).resolves.toBe('idle')
  })
})

describe('back-off', () => {
  it('stays quiet for 30 seconds after the board could not be reached', async () => {
    oneTaskDone()
    joined()
    handler = () => {
      throw new Error('down')
    }
    expect(await syncNow()).toBe('offline')
    later(OFFLINE_QUIET_MS - 1000)
    expect(await syncNow()).toBe('offline')
    expect(submits).toHaveLength(1)
    later(1000)
    handler = (_fn, body) => ok(body)
    expect(await syncNow()).toBe('idle')
    expect(submits).toHaveLength(2)
    expect(OFFLINE_QUIET_MS).toBe(30_000)
  })

  it('stays quiet for 2 minutes after the server asks to slow down', async () => {
    oneTaskDone()
    joined()
    handler = () => ({ ok: false, reason: 'slow-down' })
    expect(await syncNow()).toBe('slow-down')
    later(SLOW_DOWN_QUIET_MS - 1000)
    expect(await syncNow()).toBe('slow-down')
    expect(submits).toHaveLength(1)
    later(1000)
    handler = (_fn, body) => ok(body)
    expect(await syncNow()).toBe('idle')
    expect(SLOW_DOWN_QUIET_MS).toBe(120_000)
  })

  it('ends early when the window comes back online (endBackOff), on a rename and on a join', async () => {
    oneTaskDone()
    joined()
    handler = () => ({ ok: false, reason: 'slow-down' })
    expect(await syncNow()).toBe('slow-down')
    endBackOff()
    handler = fakeBoard()
    expect(await syncNow()).toBe('idle')
    expect(submits).toHaveLength(2)

    progressWith((p) => (p.levels[L1.id] = { tasksDone: [L1.tasks[0].id], quizPassed: true }))
    handler = () => ({ ok: false, reason: 'slow-down' })
    expect(await syncNow()).toBe('slow-down')
    handler = () => ({ ok: true, nickname: 'New Name' })
    await renameOnBoard('New Name', null)
    handler = fakeBoard()
    expect(await syncNow()).toBe('idle')
    expect(submits).toHaveLength(4)

    forgetOnThisDevice()
    progressWith((p) => (p.challengesDone = ['stub-reason']))
    handler = () => {
      throw new Error('down')
    }
    expect(await joinAndBackfill('Sam Lee', null)).toEqual({ ok: false, reason: 'offline' })
    expect(await syncNow()).toBe('offline') // a kick retries the pending join, fails, and goes quiet
    handler = fakeBoard()
    expect(await syncNow()).toBe('offline') // quiet: nothing sent
    expect(fns().slice(-1)).toEqual(['board_join'])
    expect(await joinAndBackfill('Sam Lee', null)).toEqual({ ok: true, nickname: 'Sam Lee' })
    expect(fns().slice(-2)).toEqual(['board_join', 'board_submit'])
  })
})

describe('joinAndBackfill', () => {
  it('joins with a new token, saves the identity and backfills everything already finished', async () => {
    oneTaskDone()
    const events = boardEvents()
    expect(await joinAndBackfill(' Sam Lee ', ' yorkville-w27 ')).toEqual({ ok: true, nickname: 'Sam Lee' })
    events.stop()

    expect(fns()).toEqual(['board_join', 'board_submit'])
    expect(calls[0].body).toMatchObject({ p_nickname: 'Sam Lee', p_class: 'YORKVILLE-W27' })
    const id = loadIdentity()!
    expect(id.token).toMatch(/^[0-9a-f]{64}$/)
    expect(id).toMatchObject({ nickname: 'Sam Lee', cls: 'YORKVILLE-W27', synced: [TASK_KEY()], backfill: [], pending: false })
    expect(Number.isNaN(Date.parse(id.joinedAt))).toBe(false)
    expect(submits).toEqual([{ token: id.token, backfill: true, items: [{ kind: 'task', id: `${L1.id}/${L1.tasks[0].id}` }] }])
    expect(events.count()).toBeGreaterThanOrEqual(1)
  })

  it('writes the identity as pending before asking the server', async () => {
    oneTaskDone()
    const seen: Identity[] = []
    const board = fakeBoard()
    handler = (fn, body) => {
      if (fn === 'board_join') seen.push(JSON.parse(localStorage.getItem(BOARD_STORAGE_KEY)!) as Identity)
      return board(fn, body)
    }
    await joinAndBackfill('Sam Lee', null)
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ nickname: 'Sam Lee', cls: null, pending: true, synced: [], backfill: [TASK_KEY()] })
    expect(seen[0].token).toBe(calls[0].body.p_token)
  })

  it('tells the page once the pending identity is written, before the server answers', async () => {
    const seen: (Identity | null)[] = []
    const listener = () => seen.push(loadIdentity())
    window.addEventListener(BOARD_EVENT, listener)
    let calledBack = -1
    const board = fakeBoard()
    handler = (fn, body) => {
      if (fn === 'board_join') calledBack = seen.length
      return board(fn, body)
    }
    await joinAndBackfill('Sam Lee', null)
    window.removeEventListener(BOARD_EVENT, listener)
    expect(calledBack).toBeGreaterThanOrEqual(1)
    expect(seen[0]).toMatchObject({ nickname: 'Sam Lee', pending: true })
  })

  it.each(['nickname-format', 'nickname-blocked', 'nickname-taken', 'class-format', 'class-blocked', 'busy'])(
    'forgets the pending identity when the server refuses with %s',
    async (reason) => {
      handler = () => ({ ok: false, reason })
      expect(await joinAndBackfill('Sam Lee', null)).toEqual({ ok: false, reason })
      expect(loadIdentity()).toBeNull()
      expect(localStorage.getItem(BOARD_STORAGE_KEY)).toBeNull()
      expect(fns()).toEqual(['board_join'])
    },
  )

  it('recovers a join whose reply was lost: the retry sends the same token, name and class and "already-joined" counts', async () => {
    oneTaskDone()
    handler = fakeBoard({ loseFirstJoinReply: true })
    expect(await joinAndBackfill('Sam Lee', 'class-a')).toEqual({ ok: false, reason: 'offline' })
    const pending = loadIdentity()!
    expect(pending).toMatchObject({ pending: true, nickname: 'Sam Lee', cls: 'CLASS-A' })
    expect(submits).toEqual([])

    // The learner tries again, even typing a different name: the pending join is what is confirmed.
    expect(await joinAndBackfill('Other Name', null)).toEqual({ ok: true, nickname: 'Sam Lee' })
    const joins = calls.filter((c) => c.fn === 'board_join').map((c) => c.body)
    expect(joins).toEqual([
      { p_token: pending.token, p_nickname: 'Sam Lee', p_class: 'CLASS-A' },
      { p_token: pending.token, p_nickname: 'Sam Lee', p_class: 'CLASS-A' },
    ])
    expect(loadIdentity()).toMatchObject({ token: pending.token, pending: false, synced: [TASK_KEY()] })
    expect(submits).toEqual([{ token: pending.token, backfill: true, items: [{ kind: 'task', id: `${L1.id}/${L1.tasks[0].id}` }] }])
  })

  it('a sync kick confirms a pending join too, and submits nothing while it stays pending', async () => {
    oneTaskDone()
    handler = () => {
      throw new Error('down')
    }
    expect(await joinAndBackfill('Sam Lee', null)).toEqual({ ok: false, reason: 'offline' })
    expect(await syncNow()).toBe('offline')
    expect(fns()).toEqual(['board_join', 'board_join'])
    expect(submits).toEqual([])

    handler = fakeBoard()
    later(OFFLINE_QUIET_MS)
    expect(await syncNow()).toBe('idle')
    expect(fns()).toEqual(['board_join', 'board_join', 'board_join', 'board_submit'])
    expect(submits[0].backfill).toBe(true)
    expect(loadIdentity()?.pending).toBe(false)
  })

  it('a refusal found by a sync kick forgets the pending identity', async () => {
    handler = () => {
      throw new Error('down')
    }
    await joinAndBackfill('Sam Lee', null)
    handler = () => ({ ok: false, reason: 'nickname-taken' })
    const events = boardEvents()
    expect(await syncNow()).toBe('off')
    events.stop()
    expect(loadIdentity()).toBeNull()
    expect(events.count()).toBe(1)
  })

  it('does not join when this browser will not save the identity', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    expect(await joinAndBackfill('Sam Lee', null)).toEqual({ ok: false, reason: 'storage' })
    expect(fns()).toEqual([])
    expect(loadIdentity()).toBeNull()
  })

  it('does not join when the content cannot be read, so nothing pre-join is later counted weekly', async () => {
    vi.mocked(loadLevels).mockImplementationOnce(() => {
      throw new Error('content failed')
    })
    expect(await joinAndBackfill('Sam Lee', null)).toEqual({ ok: false, reason: 'offline' })
    expect(fns()).toEqual([])
    expect(loadIdentity()).toBeNull()
  })

  it('aborts when another tab wrote a different identity right after this one', async () => {
    const other = { token: OTHER, nickname: 'Other Tab', cls: null, joinedAt: 'x', synced: [], backfill: [], pending: true }
    const real = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(function (this: Storage, key: string, value: string) {
      real.call(this, key, value)
      real.call(this, key, JSON.stringify(other))
    })
    expect(await joinAndBackfill('Sam Lee', null)).toEqual({ ok: false, reason: 'already-joined' })
    expect(fns()).toEqual([])
    expect(loadIdentity()?.token).toBe(OTHER)
  })

  it('removes its own new row when another tab took over the identity while the join was out', async () => {
    const board = fakeBoard()
    handler = (fn, body) => {
      if (fn === 'board_join') {
        localStorage.setItem(
          BOARD_STORAGE_KEY,
          JSON.stringify({ token: OTHER, nickname: 'Other Tab', cls: null, joinedAt: 'x', synced: [], backfill: [], pending: true }),
        )
      }
      return board(fn, body)
    }
    expect(await joinAndBackfill('Sam Lee', null)).toEqual({ ok: false, reason: 'already-joined' })
    expect(fns()).toEqual(['board_join', 'board_leave'])
    expect(calls[1].body.p_token).toBe(calls[0].body.p_token)
    expect(loadIdentity()?.token).toBe(OTHER)
  })

  it('refuses to join twice from one device, and is offline when switched off', async () => {
    joined()
    expect(await joinAndBackfill('Other Name', null)).toEqual({ ok: false, reason: 'already-joined' })
    localStorage.clear()
    __resetIdentityMemoryForTests()
    vi.stubEnv('VITE_BOARD_KEY', '')
    expect(await joinAndBackfill('Other Name', null)).toEqual({ ok: false, reason: 'offline' })
    expect(fns()).toEqual([])
  })
})

describe('renameOnBoard, leaveBoard and forgetOnThisDevice', () => {
  it('renames and keeps the new nickname and class; null clears the class', async () => {
    joined({ cls: 'CLASS-A', synced: ['quiz:x'] })
    handler = () => ({ ok: true, nickname: 'New Name' })
    expect(await renameOnBoard('New Name', 'class-b')).toEqual({ ok: true, nickname: 'New Name' })
    expect(loadIdentity()).toMatchObject({ token: TOKEN, nickname: 'New Name', cls: 'CLASS-B', synced: ['quiz:x'] })
    expect(await renameOnBoard('New Name', null)).toEqual({ ok: true, nickname: 'New Name' })
    expect(loadIdentity()?.cls).toBeNull()
    // @ts-expect-error the class is required, so leaving it out can't clear it by accident
    const call = () => renameOnBoard('New Name')
    expect(typeof call).toBe('function')
  })

  it('keeps the identity on a refused rename, and forgets it when the server no longer knows the player', async () => {
    joined()
    handler = () => ({ ok: false, reason: 'nickname-taken' })
    expect(await renameOnBoard('Taken Name', null)).toEqual({ ok: false, reason: 'nickname-taken' })
    expect(loadIdentity()?.nickname).toBe('Sam Lee')
    handler = () => ({ ok: false, reason: 'not-joined' })
    expect(await renameOnBoard('Any Name', null)).toEqual({ ok: false, reason: 'not-joined' })
    expect(loadIdentity()).toBeNull()
    expect(await renameOnBoard('Any Name', null)).toEqual({ ok: false, reason: 'not-joined' })
  })

  it('leaves: deletes on the server, then forgets the token on this device', async () => {
    joined()
    const events = boardEvents()
    expect(await leaveBoard()).toEqual({ ok: true })
    events.stop()
    expect(fns()).toEqual(['board_leave'])
    expect(loadIdentity()).toBeNull()
    expect(events.count()).toBe(1)
  })

  it('leaves from a pending identity too (the server may hold the row)', async () => {
    joined({ pending: true })
    expect(await leaveBoard()).toEqual({ ok: true })
    expect(calls).toEqual([{ fn: 'board_leave', body: { p_token: TOKEN } }])
    expect(loadIdentity()).toBeNull()
  })

  it('keeps the token when leaving fails, so the learner can try again or forget it on this device', async () => {
    joined()
    handler = () => {
      throw new Error('down')
    }
    expect(await leaveBoard()).toEqual({ ok: false, reason: 'offline' })
    expect(loadIdentity()?.token).toBe(TOKEN)
    const events = boardEvents()
    forgetOnThisDevice()
    events.stop()
    expect(loadIdentity()).toBeNull()
    expect(events.count()).toBe(1)
  })
})
