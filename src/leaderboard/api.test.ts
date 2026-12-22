import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { join, leave, rename, submit, top } from './api'

const URL_ = 'https://abc.supabase.co'
const PUBLISHABLE = 'sb_publishable_abc123'
const LEGACY = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.c2lnbmF0dXJl'
const TOKEN = 'a'.repeat(64)

type Call = { url: string; init: RequestInit }
let calls: Call[]
let reply: (call: Call) => Promise<Response> | Response

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  calls = []
  reply = () => json({ ok: true })
  vi.stubEnv('VITE_BOARD_URL', URL_)
  vi.stubEnv('VITE_BOARD_KEY', PUBLISHABLE)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const call = { url, init }
      calls.push(call)
      return reply(call)
    }),
  )
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const body = (i = 0) => JSON.parse(String(calls[i].init.body)) as Record<string, unknown>
const headers = (i = 0) => new Headers(calls[i].init.headers)

describe('when the board is switched off', () => {
  it('sends nothing and reports offline', async () => {
    vi.stubEnv('VITE_BOARD_KEY', '')
    expect(await join(TOKEN, 'Sam Lee')).toEqual({ ok: false, reason: 'offline' })
    expect(await submit(TOKEN, [{ kind: 'quiz', id: 'the-card' }], false)).toEqual({ ok: false, reason: 'offline' })
    expect(await rename(TOKEN, 'Sam Lee', null)).toEqual({ ok: false, reason: 'offline' })
    expect(await leave(TOKEN)).toEqual({ ok: false, reason: 'offline' })
    expect(await top('week')).toEqual({ ok: false, reason: 'offline' })
    expect(calls).toHaveLength(0)
  })
})

describe('request shape', () => {
  it('POSTs JSON to the RPC endpoint with p_* names and the publishable key as apikey only', async () => {
    reply = () => json({ ok: true, nickname: 'Sam Lee' })
    await join(TOKEN, 'Sam Lee', 'yorkville-w27')
    expect(calls[0].url).toBe(`${URL_}/rest/v1/rpc/board_join`)
    expect(calls[0].init.method).toBe('POST')
    expect(headers().get('apikey')).toBe(PUBLISHABLE)
    expect(headers().get('authorization')).toBeNull()
    expect(headers().get('content-type')).toBe('application/json')
    expect(body()).toEqual({ p_token: TOKEN, p_nickname: 'Sam Lee', p_class: 'yorkville-w27' })
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal)
    expect(calls[0].init.credentials).toBe('omit')
  })

  it('adds Authorization: Bearer only for a legacy JWT key', async () => {
    vi.stubEnv('VITE_BOARD_KEY', LEGACY)
    await leave(TOKEN)
    expect(headers().get('apikey')).toBe(LEGACY)
    expect(headers().get('authorization')).toBe(`Bearer ${LEGACY}`)
  })

  it('never puts the token in the URL', async () => {
    reply = () => json({ ok: true, rows: [], me: null, weekStart: '2027-01-11' })
    await top('all', 'CLASS-A', TOKEN)
    await submit(TOKEN, [], false)
    await rename(TOKEN, 'Sam Lee', null)
    await leave(TOKEN)
    for (const c of calls) {
      expect(c.url).not.toContain(TOKEN)
      expect(c.init.method).toBe('POST')
    }
  })

  it('names every argument for each function, with null for a missing class or token', async () => {
    reply = () => json({ ok: true })
    await join(TOKEN, 'Sam Lee')
    await submit(TOKEN, [{ kind: 'task', id: 'the-card/write-balance-story' }], true)
    await rename(TOKEN, 'New Name', 'CLASS-B')
    await leave(TOKEN)
    await top('week')
    expect(calls.map((c) => c.url.split('/').pop())).toEqual([
      'board_join',
      'board_submit',
      'board_rename',
      'board_leave',
      'board_top',
    ])
    expect(body(0)).toEqual({ p_token: TOKEN, p_nickname: 'Sam Lee', p_class: null })
    expect(body(1)).toEqual({
      p_token: TOKEN,
      p_items: [{ kind: 'task', id: 'the-card/write-balance-story' }],
      p_backfill: true,
    })
    expect(body(2)).toEqual({ p_token: TOKEN, p_nickname: 'New Name', p_class: 'CLASS-B' })
    expect(body(3)).toEqual({ p_token: TOKEN })
    expect(body(4)).toEqual({ p_period: 'week', p_class: null, p_token: null })
  })
})

describe('rename', () => {
  it('needs the class every time, so a class is never cleared by leaving it out', async () => {
    // @ts-expect-error cls is required: null clears the class on purpose
    const call = () => rename(TOKEN, 'Sam Lee')
    expect(typeof call).toBe('function')
    await rename(TOKEN, 'Sam Lee', null)
    expect(body()).toEqual({ p_token: TOKEN, p_nickname: 'Sam Lee', p_class: null })
  })
})

describe('responses', () => {
  it('passes typed successes through', async () => {
    reply = () => json({ ok: true, nickname: 'Sam Lee' })
    expect(await join(TOKEN, ' Sam Lee ')).toEqual({ ok: true, nickname: 'Sam Lee' })
    reply = () => json({ ok: true, added: 2, points: 50, skipped: 1 })
    expect(await submit(TOKEN, [], false)).toEqual({ ok: true, added: 2, points: 50, skipped: 1 })
    reply = () => json({ ok: true })
    expect(await leave(TOKEN)).toEqual({ ok: true })
    const board = {
      ok: true,
      rows: [{ rank: 1, nickname: 'Sam Lee', class: null, points: 50 }],
      me: { rank: null, nickname: 'Sam Lee', points: 0 },
      weekStart: '2027-01-11',
    }
    reply = () => json(board)
    expect(await top('week', null, TOKEN)).toEqual(board)
  })

  it('passes every known refusal through', async () => {
    const cases: [() => Promise<unknown>, string[]][] = [
      [
        () => join(TOKEN, 'x'),
        ['token', 'nickname-format', 'nickname-blocked', 'nickname-taken', 'class-format', 'class-blocked', 'already-joined', 'busy'],
      ],
      [() => submit(TOKEN, [], false), ['token', 'items', 'too-many', 'not-joined', 'slow-down']],
      [
        () => rename(TOKEN, 'x', null),
        ['token', 'nickname-format', 'nickname-blocked', 'nickname-taken', 'class-format', 'class-blocked', 'not-joined', 'slow-down', 'busy'],
      ],
      [() => leave(TOKEN), ['token']],
      [() => top('week'), ['period', 'class-format']],
    ]
    for (const [call, reasons] of cases) {
      for (const reason of reasons) {
        reply = () => json({ ok: false, reason })
        expect(await call(), reason).toEqual({ ok: false, reason })
      }
    }
  })

  it('turns an unknown reason or a bad shape into offline', async () => {
    const bad: unknown[] = [
      { ok: false, reason: 'surprise' },
      { ok: true },
      { ok: 'yes', nickname: 'x' },
      null,
      [],
      'ok',
      { ok: true, nickname: 7 },
    ]
    for (const b of bad) {
      reply = () => json(b)
      expect(await join(TOKEN, 'Sam Lee'), JSON.stringify(b)).toEqual({ ok: false, reason: 'offline' })
    }
    reply = () => json({ ok: true, rows: [{ rank: 1, nickname: 'x' }], me: null, weekStart: '2027-01-11' })
    expect(await top('week')).toEqual({ ok: false, reason: 'offline' })
    reply = () => json({ ok: true, added: -1, points: 0, skipped: 0 })
    expect(await submit(TOKEN, [], false)).toEqual({ ok: false, reason: 'offline' })
    reply = () => json({ ok: false, reason: 'slow-down' })
    expect(await leave(TOKEN)).toEqual({ ok: false, reason: 'offline' })
  })

  it('turns a non-2xx status, invalid JSON or a network error into offline', async () => {
    reply = () => json({ ok: true, nickname: 'Sam Lee' }, 500)
    expect(await join(TOKEN, 'Sam Lee')).toEqual({ ok: false, reason: 'offline' })
    reply = () => json({ message: 'Invalid API key' }, 401)
    expect(await join(TOKEN, 'Sam Lee')).toEqual({ ok: false, reason: 'offline' })
    reply = () => new Response('<html>oops</html>', { status: 200 })
    expect(await join(TOKEN, 'Sam Lee')).toEqual({ ok: false, reason: 'offline' })
    reply = () => Promise.reject(new TypeError('Failed to fetch'))
    expect(await join(TOKEN, 'Sam Lee')).toEqual({ ok: false, reason: 'offline' })
    reply = () => {
      throw new Error('sync throw')
    }
    expect(await top('all')).toEqual({ ok: false, reason: 'offline' })
  })

  it('gives up after 8 seconds and reports offline', async () => {
    vi.useFakeTimers()
    let aborted = false
    reply = ({ init }) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          aborted = true
          reject(new DOMException('aborted', 'AbortError'))
        })
      })
    const pending = submit(TOKEN, [], false)
    await vi.advanceTimersByTimeAsync(7999)
    expect(aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(aborted).toBe(true)
    expect(await pending).toEqual({ ok: false, reason: 'offline' })
  })
})
