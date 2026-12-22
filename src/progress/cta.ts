import type { Level } from '../content/levels'
import { nextLevel } from './game'
import type { Progress } from './store'

/** The primary call to action shared by the nav and the entrance page. */
export function ctaFor(levels: Level[], p: Progress): { label: string; href: string } {
  const next = nextLevel(levels, p)
  if (!next) return { label: 'Review the levels', href: '#/levels' }
  const started = p.completedLevels.length > 0 || Object.keys(p.levels).length > 0
  return {
    label: started ? `Continue Level ${next.n}` : `Start Level ${next.n}`,
    href: `#/levels/${next.id}`,
  }
}
