import type { MouseEvent, ReactNode } from 'react'
import styles from './ui.module.css'

type Common = {
  variant: 'primary' | 'secondary'
  disabled?: boolean
  /** id of the element that explains the button (read out even when disabled). */
  describedBy?: string
  /** Accessible name when it must differ from the visible text (it should still start with it). */
  ariaLabel?: string
  onClick?: (e: MouseEvent<HTMLElement>) => void
  children: ReactNode
}

type Props =
  | (Common & { as?: 'button'; type?: 'button' | 'submit'; href?: never })
  | (Common & { as: 'a'; href: string; type?: never })

export function Button(props: Props) {
  const { variant, disabled = false, describedBy, ariaLabel, onClick, children } = props
  const base = variant === 'primary' ? `${styles.btn} ${styles.primary}` : styles.btn
  const className = disabled ? `${base} ${styles.disabled}` : base
  // A disabled button stays focusable so screen readers can reach its description.
  const handle = (e: MouseEvent<HTMLElement>) => {
    if (disabled) {
      e.preventDefault()
      return
    }
    onClick?.(e)
  }
  const shared = {
    className,
    'aria-disabled': disabled ? true : undefined,
    'aria-describedby': describedBy,
    'aria-label': ariaLabel,
    onClick: handle,
    'data-click-sound': true,
  } as const
  if (props.as === 'a') {
    // An <a> without href is not a link to assistive tech, so a disabled one says so explicitly.
    return disabled ? (
      <a role="link" tabIndex={0} {...shared}>
        {children}
      </a>
    ) : (
      <a href={props.href} {...shared}>
        {children}
      </a>
    )
  }
  return (
    <button type={props.type ?? 'button'} {...shared}>
      {children}
    </button>
  )
}
