import { useState } from 'react'
import { usePageTitle } from '../../layout/usePageTitle'
import styles from './Leaderboard.module.css'
import { OnlineBoard } from './OnlineBoard'
import { PersonalBest } from './PersonalBest'

type View = 'mine' | 'online'

/** `/leaderboard`: "My best" (default, works offline) and the opt-in "Online board" (OnlineBoard). */
export function Leaderboard() {
  usePageTitle('Leaderboard')
  const [view, setView] = useState<View>('mine')
  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className={styles.title}>
        Leaderboard
      </h1>
      <p className={styles.lede}>See how far you have come. The online board is optional, for fun, and may be imperfect.</p>
      <div role="group" aria-label="Choose a board" className={styles.switch}>
        <button type="button" className={styles.switchBtn} aria-pressed={view === 'mine'} onClick={() => setView('mine')}>
          My best
        </button>
        <button type="button" className={styles.switchBtn} aria-pressed={view === 'online'} onClick={() => setView('online')}>
          Online board
        </button>
      </div>
      {view === 'mine' ? <PersonalBest /> : <OnlineBoard />}
    </div>
  )
}
