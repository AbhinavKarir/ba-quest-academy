import { z } from 'zod'

// The learner's place on the online board, kept under its own key so it can be forgotten without
// touching progress. The token is the only proof of who the player is; the database stores only its
// SHA-256 hash.

export const BOARD_STORAGE_KEY = 'bqa.board.v1'

/** Dispatched on window when the learner joins, renames or leaves, or the board forgets them. */
export const BOARD_EVENT = 'bqa:board'

export type Identity = {
  token: string
  nickname: string
  cls: string | null
  /** ISO time of joining. */
  joinedAt: string
  /** Item keys the server has confirmed. */
  synced: string[]
  /**
   * Item keys finished before joining and not yet confirmed: sent as backfill, so never weekly.
   * null when the stored list was unreadable: then every unconfirmed item is treated as backfill.
   */
  backfill: string[] | null
  /**
   * Written before board_join is sent (write-ahead), so a lost reply can be retried with the same
   * token; false once the server has confirmed the join. Nothing is submitted while pending.
   */
  pending: boolean
}

const IdentitySchema = z
  .object({
    token: z.string().regex(/^[0-9a-f]{64}$/),
    nickname: z.string(),
    cls: z.string().nullable(),
    joinedAt: z.string(),
    // An unreadable synced list only means some items are sent again (the server skips repeats).
    synced: z.array(z.string()).catch([]),
    // An unreadable backfill list means "all": nothing finished before joining may count weekly.
    backfill: z.array(z.string()).nullable().catch(null),
    // A damaged flag means pending, so the join is confirmed again rather than assumed.
    pending: z.boolean().default(false).catch(true),
  })
  .nullable()
  .catch(null)

/** 32 random bytes from crypto.getRandomValues as 64 lower-case hex characters. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The newest copy when localStorage refused to save it (full or blocked); null while storage works. */
let memory: Identity | null = null

const copy = (id: Identity): Identity => ({
  ...id,
  synced: [...id.synced],
  backfill: id.backfill === null ? null : [...id.backfill],
})

/** Test-only: forget the in-memory fallback copy. */
export function __resetIdentityMemoryForTests(): void {
  memory = null
}

/** The identity as localStorage holds it, ignoring the in-memory fallback. */
export function storedIdentity(): Identity | null {
  try {
    const raw = localStorage.getItem(BOARD_STORAGE_KEY)
    return raw === null ? null : IdentitySchema.parse(JSON.parse(raw))
  } catch {
    return null
  }
}

export function loadIdentity(): Identity | null {
  return memory ? copy(memory) : storedIdentity()
}

/**
 * Saves to localStorage; true when that worked. When it fails the identity is kept in memory for this
 * page, unless `memoryFallback` is false (a join must not start from an identity a reload would lose).
 */
export function saveIdentity(id: Identity, { memoryFallback = true }: { memoryFallback?: boolean } = {}): boolean {
  try {
    localStorage.setItem(BOARD_STORAGE_KEY, JSON.stringify(id))
    memory = null
    return true
  } catch {
    if (memoryFallback) memory = copy(id)
    return false
  }
}

/**
 * Items that arrive from a backup were finished earlier, so the online board counts them in the all-time
 * points only, never in this week's. Does nothing until the learner has joined the board.
 */
export function markAsEarlier(keys: string[]): void {
  const id = loadIdentity()
  // null already means "treat everything not yet confirmed as earlier".
  if (!id || id.backfill === null) return
  const synced = new Set(id.synced)
  saveIdentity({ ...id, backfill: [...new Set([...id.backfill, ...keys.filter((k) => !synced.has(k))])] })
}

export function clearIdentity(): void {
  memory = null
  try {
    localStorage.removeItem(BOARD_STORAGE_KEY)
  } catch {
    // storage blocked: nothing was saved there
  }
}

/** Tells every useBoardSync (and the board UI) that the identity changed. */
export function notifyBoard(): void {
  window.dispatchEvent(new Event(BOARD_EVENT))
}
