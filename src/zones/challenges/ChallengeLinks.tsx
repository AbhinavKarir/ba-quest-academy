import { useMemo } from 'react'
import { loadChallenges, type ChallengeKind } from '../../content/challenges'
import { Button } from '../../ui'
import styles from './Challenges.module.css'

/** Bottom links of a challenge page: back to the hub, and on to the next challenge of the same kind. */
export function ChallengeLinks({ kind, id }: { kind: ChallengeKind; id: string }) {
  const next = useMemo(() => {
    const same = loadChallenges().filter((c) => c.kind === kind)
    return same[same.findIndex((c) => c.id === id) + 1] ?? null
  }, [kind, id])
  return (
    <nav aria-label="More challenges" className={styles.links}>
      <Button variant="secondary" as="a" href="#/challenges">
        Back to challenges
      </Button>
      {next && (
        <Button variant="primary" as="a" href={`#/challenges/${next.id}`}>
          Next challenge
        </Button>
      )}
    </nav>
  )
}
