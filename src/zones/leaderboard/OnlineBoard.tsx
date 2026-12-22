import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { loadSite, type SiteInfo } from '../../content/site'
import { top, type LeaveResult, type Period, type TopResult } from '../../leaderboard/api'
import { boardConfig } from '../../leaderboard/config'
import { BOARD_EVENT, BOARD_STORAGE_KEY, loadIdentity, type Identity } from '../../leaderboard/identity'
import { forgetOnThisDevice, leaveBoard, subscribeSync, syncStatus } from '../../leaderboard/sync'
import { useAnnounce } from '../../ui/useCopy'
import { BoardTable } from './BoardTable'
import {
  FORGOTTEN_COPY,
  GONE_COPY,
  NOT_THROUGH_COPY,
  NO_PLACE_ALL_COPY,
  NO_PLACE_WEEK_COPY,
  OFFLINE_COPY,
  SLOW_DOWN_COPY,
  formatDay,
  isMe,
} from './boardCopy'
import { JoinForm } from './JoinForm'
import styles from './Leaderboard.module.css'
import { MyEntry } from './MyEntry'

const DEFAULT_SITE = loadSite()

/**
 * The opt-in online board. Switched off (no config): a calm note and nothing else. Not joined: what
 * joining means, and the join form. Joined: the weekly or all-time board, for everyone or the
 * learner's class, plus their own entry (rename, leave). Its two status lines are always rendered.
 */
export function OnlineBoard({ site = DEFAULT_SITE }: { site?: SiteInfo }) {
  const on = useMemo(() => boardConfig() !== null, [])
  const [identity, setIdentity] = useState<Identity | null>(() => loadIdentity())
  const current = useRef(identity)
  // Which board: this week or all time, everyone or the learner's class.
  const [period, setPeriod] = useState<Period>('week')
  const [classOnly, setClassOnly] = useState(false)
  // Set while the learner leaves or forgets on purpose, so the page does not call that "gone".
  const leavingOnPurpose = useRef(false)
  // Set while the join form's own join is out: its refusal shows on the form, not as a background one.
  const formSending = useRef(false)
  // Set once a confirmed join has moved focus and been announced; cleared by the next pending join.
  const joinHandled = useRef(false)
  const sectionRef = useRef<HTMLElement>(null)
  const { status: message, announce } = useAnnounce()

  // The view heading is rendered in every state, so focus can move to it straight away, before or
  // after the join form or the learner's entry is replaced.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const focusHeading = () => headingRef.current?.focus()

  /**
   * Reads the identity again and says what changed:
   * - a pending join confirmed (here or in the background): "You're on the board as ...", straight
   *   away, not after the backfill;
   * - a joined device that disappears without the learner leaving: "gone";
   * - a pending join refused in the background: it didn't go through.
   * Focus moves to the view heading only when it was inside this view (the replaced form or entry)
   * or nowhere.
   */
  const refresh = useCallback(() => {
    const next = loadIdentity()
    const prev = current.current
    current.current = next
    // No focus at all (a clicked button in Safari is not focused) counts as inside: moving it to the
    // heading loses nothing. Focus somewhere else on the page stays where it is.
    const active = document.activeElement
    const focusInside = active === null || active === document.body || (sectionRef.current?.contains(active) ?? false)
    if (next?.pending) joinHandled.current = false
    if (prev?.pending && next !== null && !next.pending && !joinHandled.current) {
      joinHandled.current = true
      if (focusInside) focusHeading()
      announce(`You’re on the board as ${next.nickname}.`)
    } else if (prev !== null && !prev.pending && next === null && !leavingOnPurpose.current) {
      if (focusInside) focusHeading()
      announce(GONE_COPY)
    } else if (prev?.pending && next === null && !formSending.current) {
      announce(NOT_THROUGH_COPY)
    }
    if (next === null) {
      // A later join starts on this week, for everyone.
      setPeriod('week')
      setClassOnly(false)
    }
    setIdentity(next)
  }, [announce])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === BOARD_STORAGE_KEY) refresh()
    }
    window.addEventListener(BOARD_EVENT, refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(BOARD_EVENT, refresh)
      window.removeEventListener('storage', onStorage)
    }
  }, [refresh])

  const joined = on && identity !== null && !identity.pending ? identity : null

  // ---- The board itself (joined only). ----
  const [tick, setTick] = useState(0)
  const sync = useSyncExternalStore(subscribeSync, syncStatus)

  // A sync that has just sent scores: show the new totals.
  const lastSync = useRef(sync)
  useEffect(() => {
    if (lastSync.current === 'syncing' && sync === 'idle') setTick((t) => t + 1)
    lastSync.current = sync
  }, [sync])

  const token = joined?.token ?? null
  const cls = joined?.cls ?? null
  const classQuery = classOnly && cls !== null ? cls : null
  // One board view (who, which period, which class); a reload of the same view keeps the rows on
  // screen until the new ones arrive.
  const view = token === null ? null : `${token}|${period}|${classQuery ?? ''}`
  const [loaded, setLoaded] = useState<{ view: string; res: TopResult } | null>(null)
  useEffect(() => {
    if (token === null || view === null) return
    let stale = false
    void top(period, classQuery, token).then((res) => {
      if (!stale) setLoaded({ view, res })
    })
    return () => {
      stale = true
    }
  }, [token, view, period, classQuery, tick])
  const result = loaded !== null && loaded.view === view ? loaded.res : null
  const loading = view !== null && result === null

  const statusLine = !joined
    ? ''
    : loading
      ? 'Loading the board.'
      : result !== null && !result.ok
        ? OFFLINE_COPY
        : sync === 'slow-down'
          ? SLOW_DOWN_COPY
          : sync === 'offline'
            ? OFFLINE_COPY
            : ''

  // ---- Actions. ----
  /** After joinAndBackfill: usually the confirmed join was handled already (see refresh). */
  const onJoined = useCallback(
    (nickname: string | null) => {
      refresh()
      if (joinHandled.current) return
      joinHandled.current = true
      focusHeading()
      // "already-joined": another tab joined this browser; say who it is on the board as.
      const name = nickname ?? current.current?.nickname ?? null
      if (name !== null) announce(`You’re on the board as ${name}.`)
    },
    [announce, refresh],
  )

  const onRenamed = useCallback(
    (nickname: string) => {
      refresh()
      setTick((t) => t + 1)
      announce(`Saved. You’re on the board as ${nickname}.`)
    },
    [announce, refresh],
  )

  const onLeave = useCallback(async (): Promise<LeaveResult> => {
    leavingOnPurpose.current = true
    try {
      const res = await leaveBoard()
      refresh()
      if (res.ok || res.reason === 'token') {
        focusHeading()
        announce('You left the board. Your progress on this device stays.')
      }
      return res
    } finally {
      leavingOnPurpose.current = false
    }
  }, [announce, refresh])

  const onForget = useCallback(() => {
    leavingOnPurpose.current = true
    try {
      forgetOnThisDevice()
      refresh()
    } finally {
      leavingOnPurpose.current = false
    }
    focusHeading()
    announce(FORGOTTEN_COPY)
  }, [announce, refresh])

  const rows = result?.ok ? result.rows : null
  const me = result?.ok ? result.me : null
  const myName = me?.nickname ?? joined?.nickname ?? null
  // Outside the top 50 the learner still sees where they stand; with no points here, they read why.
  const place =
    me === null || rows === null || rows.length === 0
      ? null
      : me.rank === null
        ? period === 'week'
          ? NO_PLACE_WEEK_COPY
          : NO_PLACE_ALL_COPY
        : rows.some((r) => isMe(r.nickname, myName))
          ? null
          : `Your place: ${me.rank}`
  const caption = `${period === 'week' ? 'This week' : 'All time'}, ${classQuery !== null ? `class ${classQuery}` : 'everyone'}`

  return (
    <section ref={sectionRef} aria-labelledby="online-heading" className={styles.view}>
      <h2 id="online-heading" ref={headingRef} tabIndex={-1} className={styles.h2}>
        Online board
      </h2>
      {!on ? (
        <>
          <p className={styles.note}>The online board isn’t switched on yet.</p>
          <p className={styles.note}>Your personal board works without it.</p>
        </>
      ) : null}

      <p role="status" data-testid="board-status" className={styles.statusLine}>
        {message}
      </p>
      <p role="status" data-testid="board-loading" className={styles.statusLine}>
        {statusLine}
      </p>

      {on && joined === null && (
        <JoinForm pending={identity?.pending ? identity : null} sendingRef={formSending} onJoined={onJoined} />
      )}

      {joined !== null && (
        <>
          <div className={styles.switches}>
            <div role="group" aria-label="Choose a period" className={styles.switch}>
              <button type="button" className={styles.switchBtn} aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>
                This week
              </button>
              <button type="button" className={styles.switchBtn} aria-pressed={period === 'all'} onClick={() => setPeriod('all')}>
                All time
              </button>
            </div>
            {cls !== null && (
              <div role="group" aria-label="Choose who to show" className={styles.switch}>
                <button type="button" className={styles.switchBtn} aria-pressed={!classOnly} onClick={() => setClassOnly(false)}>
                  Everyone
                </button>
                <button type="button" className={styles.switchBtn} aria-pressed={classOnly} onClick={() => setClassOnly(true)}>
                  {cls}
                </button>
              </div>
            )}
          </div>

          {period === 'week' && result?.ok && (
            <p className={styles.note}>
              Week of <time dateTime={result.weekStart}>{formatDay(result.weekStart)}</time>. The week starts on Monday,
              Toronto time.
            </p>
          )}

          {rows !== null &&
            (rows.length === 0 ? (
              <p className={styles.note}>
                {period === 'week' ? 'No scores yet this week. Finish a task to be first.' : 'No scores yet. Finish a task to be first.'}
              </p>
            ) : (
              <BoardTable caption={caption} rows={rows} me={myName} />
            ))}
          {place !== null && <p className={styles.place}>{place}</p>}

          {site.email !== null && (
            <p className={styles.note}>
              <a className={styles.link} href={`mailto:${site.email}?subject=${encodeURIComponent('Report a nickname')}`}>
                Report a nickname
              </a>
            </p>
          )}

          <MyEntry key={joined.token} identity={joined} onRenamed={onRenamed} onLeave={onLeave} onForget={onForget} />
        </>
      )}
    </section>
  )
}
