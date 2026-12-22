import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { loadLevels } from '../content/levels'
import { ctaFor } from '../progress/cta'
import { useProgress } from '../progress/useProgress'
import { SoundToggle } from '../sound/SoundToggle'
import { Button } from '../ui'
import { announcePanelOpen, useClosedByOtherPanel } from './panels'
import styles from './Shell.module.css'
import { SkipLink } from './SkipLink'

const LINKS = [
  { to: '/levels', label: 'Levels' },
  { to: '/practice', label: 'Story Lab' },
  { to: '/challenges', label: 'Challenges' },
  { to: '/cases', label: 'Case studies' },
  { to: '/toolkit', label: 'Toolkit' },
  { to: '/leaderboard', label: 'Leaderboard' },
]

export function Nav() {
  // The menu is open only on the route where it was opened, so a route change closes it
  // without setting state in an effect.
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const [progress] = useProgress()
  const cta = useMemo(() => ctaFor(loadLevels(), progress), [progress])
  const closeMenu = useCallback(() => setOpenedAt(null), [])
  useClosedByOtherPanel('menu', closeMenu)
  // Adjust state during render: a different route (including Back) forgets the old open state.
  if (openedAt !== null && openedAt !== pathname) setOpenedAt(null)
  const open = openedAt === pathname

  // A route change moves focus to the new page (the Shell does it), so focus never stays in the
  // list that is about to be hidden.

  // Close on a press outside the menu button and the list. Listening only while open.
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      const t = e.target as Node
      if (listRef.current?.contains(t) || menuRef.current?.contains(t)) return
      setOpenedAt(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      setOpenedAt(null)
      menuRef.current?.focus()
    }
  }

  return (
    <header className={styles.header} onKeyDown={onKeyDown}>
      <SkipLink />
      <div className={styles.bar}>
        <Link to="/" className={styles.mark} translate="no">
          <span className={styles.word}>BA</span>{' '}
          <b className={styles.word}>Quest</b>{' '}
          <span className={styles.word}>Academy</span>
        </Link>
        <SoundToggle />
        <button
          ref={menuRef}
          type="button"
          className={styles.menuButton}
          aria-expanded={open}
          aria-controls="main-nav-list"
          onClick={() => {
            if (open) {
              setOpenedAt(null)
            } else {
              setOpenedAt(pathname)
              announcePanelOpen('menu')
            }
          }}
        >
          Menu
        </button>
        <nav ref={listRef} aria-label="Main" id="main-nav-list" className={styles.list} data-open={open}>
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={styles.link}>
              {l.label}
            </NavLink>
          ))}
          <span className={styles.cta}>
            <Button variant="primary" as="a" href={cta.href}>
              {cta.label}
            </Button>
          </span>
        </nav>
      </div>
    </header>
  )
}
