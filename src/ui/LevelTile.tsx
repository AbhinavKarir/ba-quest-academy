import styles from './ui.module.css'

const STATE_WORD = { done: 'done', active: 'next', locked: 'locked' } as const

export function LevelTile({
  n,
  state,
  size = 'md',
  decorative = false,
}: {
  n: number
  state: 'done' | 'active' | 'locked'
  size?: 'md' | 'sm'
  /** Hidden from assistive tech where the text beside it already names the level and state (L11). */
  decorative?: boolean
}) {
  const cls = [styles.tile, state === 'done' && styles.done, state === 'active' && styles.active, size === 'sm' && styles.sm]
    .filter(Boolean)
    .join(' ')
  if (decorative) {
    return (
      <span className={cls} aria-hidden="true">
        {n}
      </span>
    )
  }
  return (
    <span className={cls} role="img" aria-label={`Level ${n}, ${STATE_WORD[state]}`}>
      {n}
    </span>
  )
}
