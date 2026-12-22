import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MutableRefObject, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import type { Identity } from '../../leaderboard/identity'
import { joinAndBackfill } from '../../leaderboard/sync'
import { Button } from '../../ui'
import { NO_ERRORS, checkFields, cleanClass, cleanNickname, errorsFor, type NameErrors } from './boardCopy'
import styles from './Leaderboard.module.css'

type FieldsProps = {
  /** Prefix for every id, so two forms never share one. */
  idPrefix: string
  nickname: string
  cls: string
  onNickname: (v: string) => void
  onCls: (v: string) => void
  errors: NameErrors
  readOnly?: boolean
  nicknameRef: RefObject<HTMLInputElement | null>
  classRef: RefObject<HTMLInputElement | null>
}

/** The nickname and class code inputs. Each error is tied to its input with aria-describedby. */
export function NameFields(p: FieldsProps) {
  const ids = {
    nickname: `${p.idPrefix}-nickname`,
    nicknameHint: `${p.idPrefix}-nickname-hint`,
    nicknameError: `${p.idPrefix}-nickname-error`,
    cls: `${p.idPrefix}-class`,
    clsHint: `${p.idPrefix}-class-hint`,
    clsError: `${p.idPrefix}-class-error`,
  }
  const describe = (hint: string, error: string, has: boolean) => (has ? `${hint} ${error}` : hint)
  return (
    <>
      <div className={styles.field}>
        <label htmlFor={ids.nickname} className={styles.label}>
          Nickname
        </label>
        <p id={ids.nicknameHint} className={styles.hint}>
          3 to 20 letters, numbers, spaces, dashes or underscores. Pick one that isn’t your real name.
        </p>
        <input
          ref={p.nicknameRef}
          id={ids.nickname}
          type="text"
          className={styles.input}
          value={p.nickname}
          onChange={(e) => p.onNickname(e.target.value)}
          readOnly={p.readOnly}
          aria-invalid={p.errors.nickname !== null}
          aria-describedby={describe(ids.nicknameHint, ids.nicknameError, p.errors.nickname !== null)}
          autoComplete="off"
          spellCheck={false}
        />
        {p.errors.nickname !== null && (
          <p id={ids.nicknameError} className={styles.error}>
            {p.errors.nickname}
          </p>
        )}
      </div>
      <div className={styles.field}>
        <label htmlFor={ids.cls} className={styles.label}>
          Class code (optional)
        </label>
        <p id={ids.clsHint} className={styles.hint}>
          Add the code your class or study group shares, like YORKVILLE-W27, to get a board for your group.
        </p>
        <input
          ref={p.classRef}
          id={ids.cls}
          type="text"
          className={styles.input}
          value={p.cls}
          onChange={(e) => p.onCls(e.target.value)}
          readOnly={p.readOnly}
          aria-invalid={p.errors.cls !== null}
          aria-describedby={describe(ids.clsHint, ids.clsError, p.errors.cls !== null)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
        {p.errors.cls !== null && (
          <p id={ids.clsError} className={styles.error}>
            {p.errors.cls}
          </p>
        )}
      </div>
    </>
  )
}

type Props = {
  /** null when not joined; a pending identity while a join waits for the server. */
  pending: Identity | null
  /** True while this form's own join is out, so the page can tell its refusal from a background one. */
  sendingRef: MutableRefObject<boolean>
  /** The join went through (or another tab had already joined): the page shows the board. */
  onJoined: (nickname: string | null) => void
}

/**
 * Not joined yet: what joining means and stores, then the form. While a join is pending (sent, no
 * answer yet, or its answer was lost) the form shows the nickname being joined, read-only, and
 * "Try again" sends that same join again: typed changes are not used until it resolves.
 */
export function JoinForm({ pending, sendingRef, onJoined }: Props) {
  const [nickname, setNickname] = useState('')
  const [cls, setCls] = useState('')
  const [errors, setErrors] = useState<NameErrors>(NO_ERRORS)
  const [sending, setSending] = useState(false)
  const nicknameRef = useRef<HTMLInputElement>(null)
  const classRef = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // A pending join (found on load, or written by this form) fills the boxes, so a refusal later
  // leaves what was asked for in them. Adjusted during render, as React advises for derived state.
  const pendingKey = pending ? `${pending.nickname}\n${pending.cls ?? ''}` : null
  const [seenPending, setSeenPending] = useState<string | null>(null)
  if (pending && pendingKey !== seenPending) {
    setSeenPending(pendingKey)
    setNickname(pending.nickname)
    setCls(pending.cls ?? '')
  }

  // A layout effect, so the error and the focus move arrive together, never one before the other.
  const focusNext = useRef<'nickname' | 'class' | null>(null)
  useLayoutEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    ;(target === 'nickname' ? nicknameRef : classRef).current?.focus()
  })

  function show(next: NameErrors) {
    setErrors(next)
    if (next.nickname) focusNext.current = 'nickname'
    else if (next.cls) focusNext.current = 'class'
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (sending) return
    let name: string
    let code: string | null
    if (pending) {
      name = pending.nickname
      code = pending.cls
    } else {
      const checked = checkFields(nickname, cls)
      if (checked.nickname || checked.cls) {
        show(checked)
        return
      }
      name = cleanNickname(nickname)
      code = cleanClass(cls)
    }
    setErrors(NO_ERRORS)
    setSending(true)
    sendingRef.current = true
    let res: Awaited<ReturnType<typeof joinAndBackfill>>
    try {
      res = await joinAndBackfill(name, code)
    } finally {
      sendingRef.current = false
    }
    // A confirmed join has already told the page (bqa:board), which may have replaced this form.
    if (alive.current) setSending(false)
    if (res.ok) onJoined(res.nickname)
    else if (res.reason === 'already-joined') onJoined(null)
    else if (alive.current) show(errorsFor(res.reason))
  }

  const readOnly = pending !== null
  return (
    <div className={styles.join}>
      <h3 id="join-heading" className={styles.h3}>
        Join the board
      </h3>
      <div data-testid="join-explainer">
        <p className={styles.note}>Joining is optional. You show up with a nickname, not your real name.</p>
        <p className={styles.note}>
          Anyone can see your nickname, your class code and your points on the board. The board stores your nickname,
          your class code if you add one, each item you finish with its points, the time it reached the board and
          whether it counts toward this week, and when you joined or changed your nickname or class code. It also keeps
          a scrambled copy of a secret code saved in this browser, so only this browser can change or remove your
          entry. It never asks for your real name or email. Supabase, which hosts the board, may keep server logs that
          include IP addresses. <Link to="/privacy">More on the Privacy page</Link>
        </p>
        <p className={styles.note}>Items you finished before joining count toward all time, not this week.</p>
        <p className={styles.note}>
          The board is for fun and may be imperfect, because scores come from browsers and can’t be fully checked.
        </p>
      </div>
      <form noValidate onSubmit={submit} className={styles.form} aria-labelledby="join-heading">
        <NameFields
          idPrefix="join"
          nickname={readOnly ? pending.nickname : nickname}
          cls={readOnly ? (pending.cls ?? '') : cls}
          onNickname={(v) => {
            setNickname(v)
            setErrors((x) => ({ ...x, nickname: null }))
          }}
          onCls={(v) => {
            setCls(v)
            setErrors((x) => ({ ...x, cls: null }))
          }}
          errors={errors}
          readOnly={readOnly}
          nicknameRef={nicknameRef}
          classRef={classRef}
        />
        <p role="status" data-testid="join-pending" className={styles.statusLine}>
          {pending ? `Joining as ${pending.nickname}.` : ''}
        </p>
        <div className={styles.actions}>
          <Button variant="primary" type="submit" disabled={sending} describedBy="join-error">
            {pending && !sending ? 'Try again' : 'Join the board'}
          </Button>
        </div>
        <p id="join-error" role="status" data-testid="join-error" className={styles.formError}>
          {errors.form ?? ''}
        </p>
      </form>
    </div>
  )
}
