import { useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { loadChallenges } from '../../content/challenges'
import { usePruneDrafts } from '../../progress/drafts'
import { NotFound } from '../placeholder/Placeholder'
import { FixChallenge } from './FixChallenge'
import { PrioritiseChallenge } from './PrioritiseChallenge'
import { SplitChallenge } from './SplitChallenge'
import { SpotChallenge } from './SpotChallenge'

/** `/challenges/:id`: picks the page for the challenge's kind. Unknown id: not found. */
export function ChallengePage() {
  const { id } = useParams()
  const challenge = useMemo(() => loadChallenges().find((c) => c.id === id), [id])
  // Drafts for Fix challenges no longer in the content are dropped.
  usePruneDrafts('fix:', () => loadChallenges().flatMap((c) => (c.kind === 'fix' ? [`fix:${c.id}`] : [])))
  if (!challenge) return <NotFound />
  switch (challenge.kind) {
    case 'fix':
      return <FixChallenge key={challenge.id} challenge={challenge} />
    case 'spot':
      return <SpotChallenge key={challenge.id} challenge={challenge} />
    case 'split':
      return <SplitChallenge key={challenge.id} challenge={challenge} />
    case 'prioritise':
      return <PrioritiseChallenge key={challenge.id} challenge={challenge} />
  }
}
