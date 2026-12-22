import { z } from 'zod'
import { boardConfig } from './config'
import type { BoardItem } from './events'

// The online board's five database functions, called through Supabase's PostgREST RPC endpoints with
// plain fetch. Every call is a POST with a JSON body, so the player token never goes in a URL.
// Any network error, timeout, non-2xx status or reply of an unexpected shape becomes
// { ok: false, reason: 'offline' }: callers only ever see the reasons below.

export const TIMEOUT_MS = 8000

export type Period = 'week' | 'all'

const nameReasons = ['token', 'nickname-format', 'nickname-blocked', 'nickname-taken', 'class-format', 'class-blocked', 'busy'] as const

const JoinReason = z.enum([...nameReasons, 'already-joined'])
const SubmitReason = z.enum(['token', 'items', 'too-many', 'not-joined', 'slow-down'])
const RenameReason = z.enum([...nameReasons, 'not-joined', 'slow-down'])
const LeaveReason = z.enum(['token'])
const TopReason = z.enum(['period', 'class-format'])

const count = z.number().int().nonnegative()

const fail = <R extends z.ZodType>(reason: R) => z.object({ ok: z.literal(false), reason })

const Named = z.object({ ok: z.literal(true), nickname: z.string() })
const JoinReply = z.union([Named, fail(JoinReason)])
const SubmitReply = z.union([z.object({ ok: z.literal(true), added: count, points: count, skipped: count }), fail(SubmitReason)])
const RenameReply = z.union([Named, fail(RenameReason)])
const LeaveReply = z.union([z.object({ ok: z.literal(true) }), fail(LeaveReason)])
const Row = z.object({ rank: z.number().int().positive(), nickname: z.string(), class: z.string().nullable(), points: count })
const Me = z.object({ rank: z.number().int().positive().nullable(), nickname: z.string(), points: count })
const TopReply = z.union([
  z.object({
    ok: z.literal(true),
    rows: z.array(Row),
    me: Me.nullable(),
    weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  fail(TopReason),
])

type Offline = { ok: false; reason: 'offline' }
export type JoinResult = z.infer<typeof JoinReply> | Offline
export type SubmitResult = z.infer<typeof SubmitReply> | Offline
export type RenameResult = z.infer<typeof RenameReply> | Offline
export type LeaveResult = z.infer<typeof LeaveReply> | Offline
export type TopResult = z.infer<typeof TopReply> | Offline
export type BoardRow = z.infer<typeof Row>
export type BoardMe = z.infer<typeof Me>

const OFFLINE: Offline = { ok: false, reason: 'offline' }

async function rpc<T>(fn: string, args: Record<string, unknown>, reply: z.ZodType<T>): Promise<T | Offline> {
  const config = boardConfig()
  if (config === null) return OFFLINE
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    apikey: config.key,
  }
  // A publishable key (sb_publishable_...) is not a JWT and goes in apikey only; a legacy anon key is
  // also the bearer token PostgREST expects.
  if (config.key.startsWith('eyJ')) headers.Authorization = `Bearer ${config.key}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`${config.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(args),
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
    })
    if (!res.ok) return OFFLINE
    const parsed = reply.safeParse(await res.json())
    return parsed.success ? parsed.data : OFFLINE
  } catch {
    return OFFLINE
  } finally {
    clearTimeout(timer)
  }
}

export function join(token: string, nickname: string, cls?: string | null): Promise<JoinResult> {
  return rpc('board_join', { p_token: token, p_nickname: nickname, p_class: cls ?? null }, JoinReply)
}

/** Backfilled items (finished before joining) count toward all time only, never toward a week. */
export function submit(token: string, items: BoardItem[], backfill: boolean): Promise<SubmitResult> {
  return rpc('board_submit', { p_token: token, p_items: items, p_backfill: backfill }, SubmitReply)
}

/** The class is required: null or empty clears the class code, so it is never cleared by leaving it out. */
export function rename(token: string, nickname: string, cls: string | null): Promise<RenameResult> {
  return rpc('board_rename', { p_token: token, p_nickname: nickname, p_class: cls }, RenameReply)
}

export function leave(token: string): Promise<LeaveResult> {
  return rpc('board_leave', { p_token: token }, LeaveReply)
}

/** The top 50 for the period, optionally for one class; `me` is filled when the token is a player's. */
export function top(period: Period, cls?: string | null, token?: string | null): Promise<TopResult> {
  return rpc('board_top', { p_period: period, p_class: cls ?? null, p_token: token ?? null }, TopReply)
}
