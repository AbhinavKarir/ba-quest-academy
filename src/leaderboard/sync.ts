import { loadLevels } from '../content/levels'
import { loadProgress } from '../progress/store'
import { join, leave, rename, submit, type JoinResult, type LeaveResult, type RenameResult } from './api'
import { boardConfig } from './config'
import { finishedItems, itemKey, unsynced, type BoardItem } from './events'
import {
  clearIdentity,
  loadIdentity,
  newToken,
  notifyBoard,
  saveIdentity,
  storedIdentity,
  type Identity,
} from './identity'
import { normaliseClass } from './nickname'

// Sends finished items to the online board. Loaded lazily by useBoardSync, so none of this is in the
// entry chunk. Nothing here throws or blocks the page. A failed sync waits for the next progress
// change, the window coming back online or the learner joining, and after a failure stays quiet for
// a while (30 seconds offline, 2 minutes after "slow down") instead of asking again on every change.

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'slow-down'

/** joinAndBackfill's result: join's, plus "storage" when this browser won't keep the identity. */
export type JoinOutcome = JoinResult | { ok: false; reason: 'storage' }

/** The database takes at most 200 items a call. */
export const BACKFILL_CHUNK = 200
/** At most 60 weekly items per player in 10 minutes, so a normal call never asks for more. */
export const SUBMIT_CHUNK = 60
export const OFFLINE_QUIET_MS = 30_000
export const SLOW_DOWN_QUIET_MS = 120_000

/** Join refusals that sending the same request again cannot change: the pending identity is dropped. */
const DEFINITE_REFUSALS = new Set(['token', 'nickname-format', 'nickname-blocked', 'nickname-taken', 'class-format', 'class-blocked', 'busy'])

let status: SyncStatus = 'off'
const listeners = new Set<(s: SyncStatus) => void>()
let running: Promise<SyncStatus> | null = null
let again = false
let quietUntil = 0
let joining: { token: string; promise: Promise<JoinResult> } | null = null

function setStatus(next: SyncStatus): void {
  if (next === status) return
  status = next
  for (const fn of listeners) fn(next)
}

export function syncStatus(): SyncStatus {
  return status
}

export function subscribeSync(fn: (s: SyncStatus) => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Ends the quiet time after a failure (the window came back online, or the learner acted). */
export function endBackOff(): void {
  quietUntil = 0
}

/** Test-only: forget the status, listeners, quiet time and any run in progress. */
export function __resetSyncForTests(): void {
  status = 'off'
  listeners.clear()
  running = null
  again = false
  quietUntil = 0
  joining = null
}

/** Forgets the identity if it still holds `token`, and tells the page. */
function forget(token: string): void {
  if (loadIdentity()?.token !== token) return
  clearIdentity()
  notifyBoard()
}

/**
 * Forgets the board on this device only (for example after leaving failed and the learner gives up):
 * the server keeps the row until it is removed there.
 */
export function forgetOnThisDevice(): void {
  clearIdentity()
  endBackOff()
  notifyBoard()
}

/** Records confirmed keys on the identity, if it still holds `token`. False when it changed meanwhile. */
function markSynced(token: string, keys: string[]): boolean {
  const current = loadIdentity()
  if (current?.token !== token) return false
  const done = new Set(keys)
  saveIdentity({
    ...current,
    synced: [...new Set([...current.synced, ...keys])],
    backfill: current.backfill === null ? null : current.backfill.filter((k) => !done.has(k)),
  })
  return true
}

function chunks(items: BoardItem[], size: number): BoardItem[][] {
  const out: BoardItem[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/**
 * Sends board_join for a pending identity, with its own token, nickname and class. The token is only
 * ever this device's, so "already-joined" means an earlier send got through and its reply was lost.
 * One send per token at a time.
 */
function completeJoin(id: Identity): Promise<JoinResult> {
  if (joining?.token === id.token) return joining.promise
  const promise = (async (): Promise<JoinResult> => {
    const res = await join(id.token, id.nickname, id.cls)
    const current = loadIdentity()
    const ours = current?.token === id.token
    if (res.ok || res.reason === 'already-joined') {
      if (!ours) {
        // Another tab replaced the identity while this join was out: nobody here holds this row.
        await leave(id.token)
        return { ok: false, reason: 'already-joined' }
      }
      const nickname = res.ok ? res.nickname : current.nickname
      saveIdentity({ ...current, nickname, pending: false })
      endBackOff()
      notifyBoard()
      return { ok: true, nickname }
    }
    if (DEFINITE_REFUSALS.has(res.reason)) forget(id.token)
    return res
  })()
  joining = { token: id.token, promise }
  void promise.finally(() => {
    if (joining?.promise === promise) joining = null
  })
  return promise
}

async function runOnce(): Promise<SyncStatus> {
  if (boardConfig() === null) return 'off'
  let id = loadIdentity()
  if (id === null) return 'off'
  if (id.pending) {
    const res = await completeJoin(id)
    if (!res.ok) return res.reason === 'offline' ? 'offline' : 'off'
    id = loadIdentity()
    if (id === null || id.pending) return 'off'
  }
  const todo = unsynced(finishedItems(loadProgress(), loadLevels()), id.synced)
  if (todo.length === 0) return 'idle'

  if (id.backfill === null) {
    // The stored list was unreadable: everything not yet confirmed goes as backfill, and the list
    // is pinned now, so items finished from here on count normally.
    id = { ...id, backfill: todo.map(itemKey) }
    saveIdentity(id)
  }
  const backfill = new Set(id.backfill)
  const batches = [
    ...chunks(todo.filter((i) => backfill.has(itemKey(i))), BACKFILL_CHUNK).map((items) => ({ items, backfill: true })),
    ...chunks(todo.filter((i) => !backfill.has(itemKey(i))), SUBMIT_CHUNK).map((items) => ({ items, backfill: false })),
  ]
  setStatus('syncing')
  for (const batch of batches) {
    const res = await submit(id.token, batch.items, batch.backfill)
    if (res.ok) {
      // Skipped items (unknown to the database, or already counted) are done too: sending them again
      // could never add points.
      if (!markSynced(id.token, batch.items.map(itemKey))) return loadIdentity() ? 'idle' : 'off'
      continue
    }
    if (res.reason === 'not-joined' || res.reason === 'token') {
      // This device is no longer on the board (the player left elsewhere or was removed).
      forget(id.token)
      return 'off'
    }
    return res.reason === 'slow-down' ? 'slow-down' : 'offline'
  }
  return 'idle'
}

async function runSafely(): Promise<SyncStatus> {
  try {
    return await runOnce()
  } catch {
    return 'offline'
  }
}

function backOff(result: SyncStatus): void {
  if (result === 'slow-down') quietUntil = Date.now() + SLOW_DOWN_QUIET_MS
  else if (result === 'offline') quietUntil = Date.now() + OFFLINE_QUIET_MS
  else quietUntil = 0
}

/**
 * Sends every finished item the server has not confirmed (confirming a pending join first). One run
 * at a time: a call during a run returns that run's promise and makes it check once more at the end,
 * so nothing is sent twice. During the quiet time after a failure it sends nothing and resolves to
 * the current status. Never rejects.
 */
export function syncNow(): Promise<SyncStatus> {
  if (running) {
    again = true
    return running
  }
  if (Date.now() < quietUntil) return Promise.resolve(status)
  running = (async () => {
    let result: SyncStatus
    do {
      again = false
      result = await runSafely()
      backOff(result)
      setStatus(result)
    } while (again && Date.now() >= quietUntil)
    running = null
    return result
  })()
  return running
}

/**
 * Joins the board, then backfills everything already finished (all-time points only, never this
 * week's). Write-ahead: the identity is saved as pending, and read back from localStorage, before
 * board_join is sent, so a lost reply is retried with the same token (here or by the next sync)
 * and no server row is left that this device can't leave. While a join is pending, calling this
 * again confirms that join (same token, nickname and class) whatever is passed.
 */
export async function joinAndBackfill(nickname: string, cls: string | null): Promise<JoinOutcome> {
  if (boardConfig() === null) return { ok: false, reason: 'offline' }
  let id = loadIdentity()
  if (id !== null && !id.pending) return { ok: false, reason: 'already-joined' }
  if (id === null) {
    let finished: string[]
    try {
      finished = finishedItems(loadProgress(), loadLevels()).map(itemKey)
    } catch {
      // Without the content the backfill can't be known, and pre-join items must never count weekly.
      return { ok: false, reason: 'offline' }
    }
    const token = newToken()
    const pending: Identity = {
      token,
      nickname: nickname.replace(/^ +| +$/g, ''),
      cls: normaliseClass(cls),
      joinedAt: new Date().toISOString(),
      synced: [],
      backfill: finished,
      pending: true,
    }
    if (!saveIdentity(pending, { memoryFallback: false })) return { ok: false, reason: 'storage' }
    const stored = storedIdentity()
    if (stored === null) {
      clearIdentity()
      return { ok: false, reason: 'storage' }
    }
    // Another tab wrote its own identity in between: that one stands.
    if (stored.token !== token) return { ok: false, reason: 'already-joined' }
    id = stored
    // The page shows "Joining as ..." while the join is out (and after a lost reply).
    notifyBoard()
  }
  const res = await completeJoin(id)
  if (res.ok) await syncNow()
  return res
}

/** Changes the nickname and class code (null clears the class), keeping the identity in step. */
export async function renameOnBoard(nickname: string, cls: string | null): Promise<RenameResult> {
  const id = loadIdentity()
  if (id === null || id.pending) return { ok: false, reason: 'not-joined' }
  const res = await rename(id.token, nickname, cls)
  if (res.ok) {
    endBackOff()
    const current = loadIdentity()
    if (current?.token === id.token) {
      saveIdentity({ ...current, nickname: res.nickname, cls: normaliseClass(cls) })
      notifyBoard()
    }
  } else if (res.reason === 'not-joined' || res.reason === 'token') {
    forget(id.token)
  }
  return res
}

/**
 * Leaves the board: the server deletes the player and every event, then this device forgets the
 * token. Works on a pending join too (the server may hold the row). When the server can't be reached
 * the token is kept, so leaving can be tried again (or forgotten with forgetOnThisDevice).
 */
export async function leaveBoard(): Promise<LeaveResult> {
  const id = loadIdentity()
  if (id === null) return { ok: true }
  const res = await leave(id.token)
  if (res.ok || res.reason === 'token') forget(id.token)
  return res
}
