import { useEffect, useRef, useState } from 'react'
import { hub } from '@lucasmarkes/hairline'
import type { Figure } from '@lucasmarkes/hairline'
import { useReducedMotion } from '../../motion/useReducedMotion'
import styles from './Home.module.css'

/**
 * WCAG 2.2.2: autoplay stops at 3 s. Told to stop, the figure eases back to rest over about
 * 1.5 s (measured in Chrome), so all motion ends by about 4.6 s, inside the 5 s limit.
 */
export const AUTOPLAY_MS = 3000

/**
 * One decorative Hairline figure. It plays for 3 s and is still by about 4.6 s; "Pause animation" stops it sooner and
 * "Play animation" starts it again (a visitor who presses Play keeps it playing until they pause it).
 * Still, with no control, under reduced motion. Colours come from tokens in Home.module.css.
 */
export function HeroFigure() {
  const reduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const figureRef = useRef<Figure | null>(null)
  // Latest value for the mount effect, which must not re-run (and rebuild the figure) when it changes.
  const reducedRef = useRef(reduced)
  useEffect(() => {
    reducedRef.current = reduced
  }, [reduced])
  const [playing, setPlaying] = useState(true)
  const stopTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!ref.current) return
    const figure = hub(ref.current, { theme: 'light', intensity: 0.6, play: !reducedRef.current })
    figureRef.current = figure
    // Autoplay stops by itself after 3 s (AUTOPLAY_MS).
    stopTimer.current = window.setTimeout(() => setPlaying(false), AUTOPLAY_MS)
    return () => {
      window.clearTimeout(stopTimer.current)
      figure.destroy()
      figureRef.current = null
    }
  }, [])

  // Skip the first run: the figure was created with the right play value.
  const applied = useRef<boolean | null>(null)
  const play = playing && !reduced
  useEffect(() => {
    if (applied.current === null) {
      applied.current = play
      return
    }
    if (applied.current === play) return
    applied.current = play
    figureRef.current?.update({ play })
  }, [play])

  const toggle = () => {
    // A choice by the visitor replaces the 3 s autoplay limit.
    window.clearTimeout(stopTimer.current)
    setPlaying((p) => !p)
  }

  return (
    <div className={styles.figureRow}>
      <div
        ref={ref}
        className={`${styles.figure} ${reduced ? styles.still : ''}`}
        aria-hidden="true"
        data-testid="hero-figure"
      />
      {/* A quiet text control (round 1): it must not compete with the hero's calls to action. */}
      {!reduced && (
        <button type="button" className={styles.motionToggle} onClick={toggle}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
            {playing ? (
              <path d="M2 1h3v10H2zM7 1h3v10H7z" fill="currentColor" />
            ) : (
              <path d="M2 1l9 5-9 5z" fill="currentColor" />
            )}
          </svg>
          {playing ? 'Pause animation' : 'Play animation'}
        </button>
      )}
    </div>
  )
}
