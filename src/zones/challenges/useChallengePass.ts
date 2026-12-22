import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadChallenges } from '../../content/challenges'
import { passChallenge, type Outcome } from '../../progress/game'
import { useProgress } from '../../progress/useProgress'
import { useSound } from '../../sound/sound'

/** The badge sound follows the "correct" sound by this much, so the two do not play on top of each other. */
const BADGE_DELAY_MS = 600

/**
 * Records a passed challenge in progress and returns what it earned. A repeat earns nothing
 * (passChallenge is idempotent). When the pass earns a badge, `badge` is set and the badge sound
 * plays a moment later; the timer is cleared if the page goes away first. The caller plays "correct".
 */
export function useChallengePass() {
  const all = useMemo(() => loadChallenges(), [])
  const [progress, update] = useProgress()
  const { play } = useSound()
  const [badge, setBadge] = useState<Outcome['badgeEarned']>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const pass = useCallback(
    (id: string): Outcome => {
      // update() applies the function to the latest stored progress, so keep its outcome here.
      const box: { outcome?: Outcome } = {}
      update((p) => {
        box.outcome = passChallenge(p, id, all, new Date())
        return box.outcome.progress
      })
      const outcome = box.outcome!
      if (outcome.badgeEarned) {
        setBadge(outcome.badgeEarned)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => play('badge'), BADGE_DELAY_MS)
      }
      return outcome
    },
    [update, all, play],
  )

  return { pass, badge, done: progress.challengesDone, all }
}
