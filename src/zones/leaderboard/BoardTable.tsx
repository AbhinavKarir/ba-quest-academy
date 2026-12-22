import type { BoardRow } from '../../leaderboard/api'
import { isMe } from './boardCopy'
import styles from './Leaderboard.module.css'

type Props = {
  caption: string
  rows: BoardRow[]
  /** The learner's nickname, to mark their own row; null when they are not on this board. */
  me: string | null
}

/**
 * The top of one board. Nicknames and class codes are other people's words: they are only ever
 * rendered as text. The learner's own row says "(you)" in words, with a fill as a second cue.
 */
export function BoardTable({ caption, rows, me }: Props) {
  return (
    <table className={styles.table}>
      <caption className={styles.caption}>{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className={styles.num}>
            Rank
          </th>
          <th scope="col">Nickname</th>
          <th scope="col">Class</th>
          <th scope="col" className={styles.num}>
            Points
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const mine = isMe(r.nickname, me)
          return (
            <tr key={r.nickname} className={mine ? styles.mine : undefined}>
              <td className={styles.num}>{r.rank}</td>
              <th scope="row" className={styles.name}>
                {r.nickname}
                {mine && <span className={styles.you}> (you)</span>}
              </th>
              <td className={styles.cls}>{r.class ?? 'None'}</td>
              <td className={styles.num}>{r.points}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
