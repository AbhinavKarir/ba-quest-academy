import { afterEach, describe, expect, it, vi } from 'vitest'
import { isPublicBoardKey } from '../../scripts/check-board-key.mjs'
import { boardConfig } from './config'

const KEY = 'sb_publishable_abcDEF123_-xyz'
const prod = (env: Record<string, unknown>) => ({ DEV: false, ...env })

describe('boardConfig', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is null when either value is missing or blank', () => {
    expect(boardConfig(prod({}))).toBeNull()
    expect(boardConfig(prod({ VITE_BOARD_URL: 'https://abc.supabase.co' }))).toBeNull()
    expect(boardConfig(prod({ VITE_BOARD_KEY: KEY }))).toBeNull()
    expect(boardConfig(prod({ VITE_BOARD_URL: '  ', VITE_BOARD_KEY: KEY }))).toBeNull()
    expect(boardConfig(prod({ VITE_BOARD_URL: 'https://abc.supabase.co', VITE_BOARD_KEY: '   ' }))).toBeNull()
  })

  it('trims both values and drops trailing slashes from the URL', () => {
    expect(boardConfig(prod({ VITE_BOARD_URL: ' https://abc.supabase.co/ ', VITE_BOARD_KEY: ` ${KEY}\n` }))).toEqual({
      url: 'https://abc.supabase.co',
      key: KEY,
    })
  })

  it('needs https in a production build', () => {
    expect(boardConfig(prod({ VITE_BOARD_URL: 'http://abc.supabase.co', VITE_BOARD_KEY: KEY }))).toBeNull()
    expect(boardConfig(prod({ VITE_BOARD_URL: 'ftp://abc.supabase.co', VITE_BOARD_KEY: KEY }))).toBeNull()
    expect(boardConfig(prod({ VITE_BOARD_URL: 'abc.supabase.co', VITE_BOARD_KEY: KEY }))).toBeNull()
    expect(boardConfig(prod({ VITE_BOARD_URL: 'not a url', VITE_BOARD_KEY: KEY }))).toBeNull()
  })

  it('allows http only in development or with VITE_BOARD_ALLOW_HTTP=1', () => {
    const local = { VITE_BOARD_URL: 'http://127.0.0.1:54321', VITE_BOARD_KEY: 'dev' }
    expect(boardConfig({ ...local, DEV: true })).toEqual({ url: 'http://127.0.0.1:54321', key: 'dev' })
    expect(boardConfig(prod({ ...local, VITE_BOARD_ALLOW_HTTP: '1' }))).toEqual({ url: 'http://127.0.0.1:54321', key: 'dev' })
    expect(boardConfig(prod({ ...local, VITE_BOARD_ALLOW_HTTP: 'true' }))).toBeNull()
    expect(boardConfig(prod(local))).toBeNull()
  })

  it('refuses a URL with a query, a fragment or a user name, and a key that is not one plain token', () => {
    for (const url of ['https://abc.supabase.co/?x=1', 'https://abc.supabase.co/#x', 'https://me:pw@abc.supabase.co']) {
      expect(boardConfig(prod({ VITE_BOARD_URL: url, VITE_BOARD_KEY: KEY })), url).toBeNull()
    }
    for (const key of ['two words', 'line\nbreak', 'quote"d']) {
      expect(boardConfig(prod({ VITE_BOARD_URL: 'https://abc.supabase.co', VITE_BOARD_KEY: key })), key).toBeNull()
    }
  })

  it('refuses a secret key, so it can never be built into the public site', () => {
    const url = 'https://abc.supabase.co'
    expect(boardConfig(prod({ VITE_BOARD_URL: url, VITE_BOARD_KEY: 'sb_secret_abcDEF123_-xyz' }))).toBeNull()
    expect(boardConfig({ DEV: true, VITE_BOARD_URL: url, VITE_BOARD_KEY: 'sb_secret_abc' })).toBeNull()
  })

  it('takes a legacy JWT key only when its role is anon', () => {
    const url = 'https://abc.supabase.co'
    const b64url = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const jwt = (payload: unknown) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.c2lnbmF0dXJl`
    const anon = jwt({ iss: 'supabase', role: 'anon', ref: 'abc' })
    expect(anon.startsWith('eyJ')).toBe(true)
    expect(boardConfig(prod({ VITE_BOARD_URL: url, VITE_BOARD_KEY: anon }))).toEqual({ url, key: anon })
    for (const key of [
      jwt({ iss: 'supabase', role: 'service_role', ref: 'abc' }),
      jwt({ iss: 'supabase', role: 'authenticated' }),
      jwt({ iss: 'supabase' }),
      jwt(['anon']),
      'eyJhbGciOiJIUzI1NiJ9.not-base64-json.sig',
      'eyJhbGciOiJIUzI1NiJ9',
    ]) {
      expect(boardConfig(prod({ VITE_BOARD_URL: url, VITE_BOARD_KEY: key })), key).toBeNull()
    }
  })

  it('agrees with scripts/check-board-key.mjs, which the deploy workflow runs before the build', () => {
    const b64url = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const jwt = (payload: unknown) => `${b64url({ alg: 'HS256' })}.${b64url(payload)}.sig`
    for (const key of [
      KEY, 'dev', 'sb_secret_abc', jwt({ role: 'anon' }), jwt({ role: 'service_role' }), jwt({}), jwt(null),
      jwt({ role: 'anon', name: '\u00e9\u00e8' }), 'eyJ', 'eyJ.x.y', 'eyJhbGciOiJIUzI1NiJ9.e30.sig',
    ]) {
      const accepted = boardConfig(prod({ VITE_BOARD_URL: 'https://abc.supabase.co', VITE_BOARD_KEY: key })) !== null
      expect(isPublicBoardKey(key), key).toBe(accepted)
    }
  })

  it('reads import.meta.env by default', () => {
    vi.stubEnv('VITE_BOARD_URL', 'https://abc.supabase.co')
    vi.stubEnv('VITE_BOARD_KEY', KEY)
    expect(boardConfig()).toEqual({ url: 'https://abc.supabase.co', key: KEY })
    vi.stubEnv('VITE_BOARD_KEY', '')
    expect(boardConfig()).toBeNull()
  })
})
