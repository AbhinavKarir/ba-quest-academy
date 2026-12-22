import type { ElementType, ReactNode } from 'react'
import styles from './ui.module.css'

export function Panel({
  as: Tag = 'div',
  children,
  className,
}: {
  as?: ElementType
  children: ReactNode
  className?: string
}) {
  return <Tag className={className ? `${styles.panel} ${className}` : styles.panel}>{children}</Tag>
}
