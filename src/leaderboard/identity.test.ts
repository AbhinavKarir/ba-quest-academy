import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PROGRESS_KEY } from '../progress/store'
import {
  BOARD_STORAGE_KEY,
  __resetIdentityMemoryForTests,
  clearIdentity,
  loadIdentity,
  newToken,
  saveIdentity,
  storedIdentity,
  type Identity,
} from './identity'

const me: Identity = {
  token: 'ab'.repeat(32),
  nickname: 'Sam Lee',
  cls: 'YORKVILLE-W27',
  joinedAt: '2027-01-13T17:00:00.000Z',
  synced: ['quiz:the-card'],
  backfill: ['task:the-card/write-balance-story'],
  pending: false,
}

beforeEach(() => {
  localStorage.clear()
  __resetIdentityMemoryForTests()
})

afterEach(() => vi.restoreAllMocks())

describe('newToken', () => {
  it('makes 64 lower-case hex characters from crypto.getRandomValues, different each time', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues')
    const a = newToken()
    const b = newToken()
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(b).toMatch(/^[0-9a-f]{64}$/)
    expect(a).not.toBe(b)
    expect(spy).toHaveBeenCalled()
  })
})

describe('identity storage', () => {
  it('uses its own key, apart from progress', () => {
    expect(BOARD_STORAGE_KEY).toBe('bqa.board.v1')
    expect(BOARD_STORAGE_KEY).not.toBe(PROGRESS_KEY)
  })

  it('is null before joining', () => {
    expect(loadIdentity()).toBeNull()
  })

  it('saves and loads', () => {
    expect(saveIdentity(me)).toBe(true)
    expect(JSON.parse(localStorage.getItem('bqa.board.v1')!)).toEqual(me)
    expect(loadIdentity()).toEqual(me)
  })

  it('reads an identity saved without a backfill list or pending flag: backfill unknown (null), not pending', () => {
    const { backfill: _b, pending: _p, ...older } = me
    localStorage.setItem('bqa.board.v1', JSON.stringify(older))
    expect(loadIdentity()).toEqual({ ...me, backfill: null, pending: false })
  })

  it('keeps the identity when only the lists are damaged: synced empties, backfill becomes null (all)', () => {
    localStorage.setItem('bqa.board.v1', JSON.stringify({ ...me, synced: 'nope', backfill: [1, 2] }))
    expect(loadIdentity()).toEqual({ ...me, synced: [], backfill: null })
  })

  it('keeps a null backfill (meaning every unconfirmed item) through save and load', () => {
    saveIdentity({ ...me, backfill: null })
    expect(loadIdentity()?.backfill).toBeNull()
  })

  it('treats a damaged pending flag as pending, so the join is confirmed again rather than assumed', () => {
    localStorage.setItem('bqa.board.v1', JSON.stringify({ ...me, pending: 'yes' }))
    expect(loadIdentity()?.pending).toBe(true)
  })

  it.each([
    ['not JSON', '{oops'],
    ['null', 'null'],
    ['an array', '[]'],
    ['a short token', JSON.stringify({ ...me, token: 'abc' })],
    ['an upper-case token', JSON.stringify({ ...me, token: 'AB'.repeat(32) })],
    ['no nickname', JSON.stringify({ ...me, nickname: undefined })],
    ['a numeric class', JSON.stringify({ ...me, cls: 7 })],
  ])('treats a corrupt save (%s) as not joined', (_name, raw) => {
    localStorage.setItem('bqa.board.v1', raw)
    expect(loadIdentity()).toBeNull()
  })

  it('clears the identity and leaves progress alone', () => {
    localStorage.setItem(PROGRESS_KEY, '{"keep":true}')
    saveIdentity(me)
    clearIdentity()
    expect(loadIdentity()).toBeNull()
    expect(localStorage.getItem('bqa.board.v1')).toBeNull()
    expect(localStorage.getItem(PROGRESS_KEY)).toBe('{"keep":true}')
  })

  it('keeps working in memory when storage refuses to save, and forgets on clear', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    expect(saveIdentity(me)).toBe(false)
    expect(loadIdentity()).toEqual(me)
    expect(storedIdentity()).toBeNull()
    clearIdentity()
    expect(loadIdentity()).toBeNull()
  })

  it('can refuse the in-memory fallback, so a failed save leaves nothing behind', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    expect(saveIdentity(me, { memoryFallback: false })).toBe(false)
    expect(loadIdentity()).toBeNull()
  })

  it('storedIdentity reads localStorage only, through the schema', () => {
    saveIdentity(me)
    expect(storedIdentity()).toEqual(me)
    localStorage.setItem('bqa.board.v1', '{oops')
    expect(storedIdentity()).toBeNull()
  })

  it('never throws when storage cannot be read at all', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(loadIdentity()).toBeNull()
    expect(() => clearIdentity()).not.toThrow()
  })
})
