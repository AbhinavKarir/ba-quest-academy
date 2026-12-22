import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { LeaveResult } from '../../leaderboard/api'
import type { Identity } from '../../leaderboard/identity'
import { renameOnBoard } from '../../leaderboard/sync'
import { Button } from '../../ui'
import ui from '../../ui/ui.module.css'
import { NO_ERRORS, checkFields, cleanClass, cleanNickname, errorsFor, type NameErrors } from './boardCopy'
import { NameFields } from './JoinForm'
import styles from './Leaderboard.module.css'

type Props = {
  identity: Identity
  /** The rename went through. */
  onRenamed: (nickname: string) => void
  /** Leaves the board; on success the page moves focus and says so. */
  onLeave: () => Promise<LeaveResult>
  /** Forgets the board on this device only, after leaving could not reach it. */
  onForget: () => void
}

const QUESTION = 'Leaving removes your nickname and scores from every board. Your progress on this device stays. Leave?'

/**
 * The learner's own entry: who they are on the board, a disclosure to change the nickname or class
 * code, and "Leave the board" with an inline confirmation. Focus follows the case study's early
 * reveal pattern: the question takes focus when shown, Stay returns it to the Leave button.
 */
export function MyEntry({ identity, onRenamed, onLeave, onForget }: Props) {
  const [open, setOpen] = useState(false)
  const [nickname, setNickname] = useState(identity.nickname)
  const [cls, setCls] = useState(identity.cls ?? '')
  const [errors, setErrors] = useState<NameErrors>(NO_ERRORS)
  const [saving, setSaving] = useState(false)
  const [asking, setAsking] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const toggleRef = useRef<HTMLButtonElement>(null)
  const nicknameRef = useRef<HTMLInputElement>(null)
  const classRef = useRef<HTMLInputElement>(null)
  const leaveBtnRef = useRef<HTMLSpanElement>(null)
  const questionRef = useRef<HTMLParagraphElement>(null)
  const failedRef = useRef<HTMLParagraphElement>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // Focus moves (WCAG 2.4.3) once the element it targets is rendered.
  const focusNext = useRef<'toggle' | 'nickname' | 'class' | 'question' | 'leave' | 'failed' | null>(null)
  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    const el =
      target === 'leave'
        ? leaveBtnRef.current?.querySelector('button')
        : { toggle: toggleRef, nickname: nicknameRef, class: classRef, question: questionRef, failed: failedRef }[target]
            .current
    el?.focus()
  })

  function toggle() {
    if (!open) {
      setNickname(identity.nickname)
      setCls(identity.cls ?? '')
      setErrors(NO_ERRORS)
    }
    setOpen(!open)
  }

  function show(next: NameErrors) {
    setErrors(next)
    if (next.nickname) focusNext.current = 'nickname'
    else if (next.cls) focusNext.current = 'class'
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const checked = checkFields(nickname, cls)
    if (checked.nickname || checked.cls) {
      show(checked)
      return
    }
    setErrors(NO_ERRORS)
    setSaving(true)
    const res = await renameOnBoard(cleanNickname(nickname), cleanClass(cls))
    // "not-joined" or "token": the board forgot this device and the page shows the join form instead.
    if (!alive.current) return
    setSaving(false)
    if (res.ok) {
      setOpen(false)
      focusNext.current = 'toggle'
      onRenamed(res.nickname)
    } else {
      // A clash while renaming is rare and passes on its own: it reads as "can't be reached".
      show(errorsFor(res.reason === 'busy' ? 'offline' : res.reason))
    }
  }

  async function leave() {
    setLeaving(true)
    const res = await onLeave()
    if (!alive.current) return
    setLeaving(false)
    setAsking(false)
    if (!res.ok) {
      setFailed(true)
      focusNext.current = 'failed'
    }
  }

  return (
    <div className={styles.entry}>
      <h3 className={styles.h3}>Your entry</h3>
      <p className={styles.note}>
        {`You’re on the board as ${identity.nickname}`}
        {identity.cls !== null ? `, in class ${identity.cls}.` : '.'}
      </p>

      <button
        ref={toggleRef}
        type="button"
        className={ui.btn}
        aria-expanded={open}
        aria-controls="rename-form"
        onClick={toggle}
      >
        Change nickname or class
      </button>
      {open && (
        <form id="rename-form" noValidate onSubmit={save} className={styles.form} aria-label="Change nickname or class">
          <NameFields
            idPrefix="rename"
            nickname={nickname}
            cls={cls}
            onNickname={(v) => {
              setNickname(v)
              setErrors((x) => ({ ...x, nickname: null }))
            }}
            onCls={(v) => {
              setCls(v)
              setErrors((x) => ({ ...x, cls: null }))
            }}
            errors={errors}
            nicknameRef={nicknameRef}
            classRef={classRef}
          />
          <div className={styles.actions}>
            <Button variant="primary" type="submit" disabled={saving} describedBy="rename-error">
              Save
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false)
                focusNext.current = 'toggle'
              }}
            >
              Cancel
            </Button>
          </div>
          <p id="rename-error" role="status" data-testid="rename-error" className={styles.formError}>
            {errors.form ?? ''}
          </p>
        </form>
      )}

      <div className={styles.actions}>
        {!asking && (
          <span ref={leaveBtnRef}>
            <Button
              variant="secondary"
              onClick={() => {
                setFailed(false)
                setAsking(true)
                focusNext.current = 'question'
              }}
            >
              Leave the board
            </Button>
          </span>
        )}
      </div>
      {asking && (
        <div role="group" aria-labelledby="leave-confirm-q" className={styles.confirm}>
          <p id="leave-confirm-q" tabIndex={-1} ref={questionRef} className={styles.confirmText}>
            {QUESTION}
          </p>
          <div className={styles.actions}>
            <Button variant="secondary" disabled={leaving} onClick={() => void leave()}>
              {leaving ? 'Leaving' : 'Leave'}
            </Button>
            <Button
              variant="primary"
              disabled={leaving}
              onClick={() => {
                setAsking(false)
                focusNext.current = 'leave'
              }}
            >
              Stay
            </Button>
          </div>
        </div>
      )}
      {failed && (
        <div className={styles.confirm}>
          <p tabIndex={-1} ref={failedRef} className={styles.confirmText}>
            The board can’t be reached, so you’re still on it. Try again later.
          </p>
          <p className={styles.note}>Your nickname stays on the board until leaving works or the site owner removes it.</p>
          <Button variant="secondary" onClick={onForget}>
            Forget on this device
          </Button>
        </div>
      )}
    </div>
  )
}
