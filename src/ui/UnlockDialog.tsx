import { useEffect, useId, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { useReducedMotion } from '../motion/useReducedMotion'
import { Button } from './Button'
import { LevelTile } from './LevelTile'
import styles from './UnlockDialog.module.css'

const LEVELS = [1, 2, 3, 4, 5, 6, 7]
const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'

type Props = {
  open: boolean
  /** The newly unlocked level. */
  level: { n: number; name: string }
  /** The level just completed. */
  finished: { name: string }
  xp: number
  badge?: { name: string; reason: string }
  onStart: () => void
  onClose: () => void
}

/** Modal "level unlocked" dialog. Native <dialog>: Escape closes, backdrop clicks are ignored, Tab stays inside. */
export function UnlockDialog({ open, level, finished, xp, badge, onStart, onClose }: Props) {
  const reduced = useReducedMotion()
  const headingId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    headingRef.current?.focus()
    return () => {
      if (dialog?.open) dialog.close()
      opener?.focus()
    }
  }, [open])

  if (!open) return null

  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
      return
    }
    if (e.key !== 'Tab') return
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE))
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === headingRef.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={headingId}
      onKeyDown={onKeyDown}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className={styles.heading}>
        Level {level.n} unlocked
      </h2>
      <p className={styles.body}>
        You finished {finished.name} with {xp} XP. Next up: {level.name}.
      </p>
      <div className={styles.tiles}>
        {LEVELS.map((n) => (
          <span key={n} className={n === level.n && !reduced ? styles.pop : undefined}>
            <LevelTile n={n} state={n < level.n ? 'done' : n === level.n ? 'active' : 'locked'} />
          </span>
        ))}
      </div>
      {badge && (
        <div className={styles.badge}>
          <span className={styles.check} aria-hidden="true">
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square">
              <path d="M5 12.5l5 5L19 7" />
            </svg>
          </span>
          <div>
            <strong>Badge earned: {badge.name}</strong>
            <p>{badge.reason}</p>
          </div>
        </div>
      )}
      <div className={styles.actions}>
        <Button variant="primary" onClick={onStart}>
          Start Level {level.n}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Back to levels
        </Button>
      </div>
    </dialog>
  )
}
