export type BoardConfig = { url: string; key: string }

type BoardEnv = {
  DEV?: boolean
  VITE_BOARD_URL?: unknown
  VITE_BOARD_KEY?: unknown
  VITE_BOARD_ALLOW_HTTP?: unknown
}

/** A Supabase publishable key (sb_publishable_...), a legacy anon JWT (eyJ...) or the local dev key. */
const KEY_PATTERN = /^[A-Za-z0-9._-]+$/

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/**
 * False for a key that must never ship in the site's JavaScript: a Supabase secret key
 * (sb_secret_...) or a legacy JWT whose role is not anon (the service_role key bypasses every rule).
 * A JWT whose payload can't be read is refused too.
 */
function isPublicKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return false
  if (!key.startsWith('eyJ')) return true
  try {
    const part = key.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    if (!part) return false
    const payload: unknown = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')))
    return typeof payload === 'object' && payload !== null && (payload as { role?: unknown }).role === 'anon'
  } catch {
    return false
  }
}

/**
 * The online board's project URL and public key from VITE_BOARD_URL and VITE_BOARD_KEY, or null when
 * either is missing or unusable (then the board is switched off and nothing is sent). The URL must be
 * https; plain http is allowed only in development or when VITE_BOARD_ALLOW_HTTP is "1" (the local
 * board server), so a production build never sends a token in the clear.
 */
export function boardConfig(env: BoardEnv = import.meta.env): BoardConfig | null {
  const rawUrl = text(env.VITE_BOARD_URL)
  const key = text(env.VITE_BOARD_KEY)
  if (rawUrl === '' || key === '' || !KEY_PATTERN.test(key) || !isPublicKey(key)) return null
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  const allowHttp = env.DEV === true || env.VITE_BOARD_ALLOW_HTTP === '1'
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) return null
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') return null
  // Also refuses a bare "?" or "#", which URL reports as empty.
  if (/[?#]/.test(rawUrl)) return null
  return { url: `${url.origin}${url.pathname}`.replace(/\/+$/, ''), key }
}
