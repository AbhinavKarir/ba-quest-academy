import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import type { SplitChallenge as SplitChallengeData } from '../../content/challenges'
import { XP } from '../../progress/game'
import { useSound } from '../../sound/sound'
import { Button, Panel } from '../../ui'
import { usePageTitle } from '../../layout/usePageTitle'
import { ChallengeLinks } from './ChallengeLinks'
import { UNSORTED, answerPlacement, moveCard, startPlacement, wrongSlices } from './rules'
import { useChallengePass } from './useChallengePass'
import styles from './Challenges.module.css'
import split from './Split.module.css'
import ui from '../../ui/ui.module.css'

type MessageBody =
  | { kind: 'move'; text: string }
  | { kind: 'fail'; names: string[]; attempt: number }
  | { kind: 'pass'; xp: number }
  | { kind: 'reveal' }
type Message = MessageBody & { seq: number }

/** "Slice 2" from "Slice 2: Get set up for direct deposit". */
const shortName = (label: string) => label.split(':')[0].trim()

function failText(names: string[], attempt: number): string {
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  const verb = names.length === 1 ? 'has' : 'each have'
  const more = attempt === 2 ? ' You can now show the answer.' : ''
  return `${list} ${verb} a card that belongs elsewhere.${more}`
}

const WRONG_SLICE = 'This slice has a card that belongs elsewhere.'
const DRAG_TYPE = 'text/plain'

/**
 * Split the epic: sort story cards into slices. Every card has one button per slice, so a tap (or
 * Enter) moves it, and it can also be dragged with a pointer (native HTML drag and drop). While cards
 * are being sorted, focus goes to the next unsorted card, so the next tap is in the same place; a card
 * moved out of a slice keeps focus in its new list. Both paths call the same move(), so they give
 * the same state and the same announcement. Check: all right passes
 * (+15 once); otherwise each wrong slice says so. After two failed checks "Show the answer" places
 * every card and shows the explanation without XP.
 */
export function SplitChallenge({ challenge }: { challenge: SplitChallengeData }) {
  usePageTitle(challenge.title)
  const uid = useId()
  const { play } = useSound()
  const { pass, badge } = useChallengePass()
  const [placement, setPlacement] = useState(() => startPlacement(challenge))
  const [message, setMessageState] = useState<Message | null>(null)
  const seq = useRef(0)
  const [wrong, setWrong] = useState<string[]>([])
  const [fails, setFails] = useState(0)
  const [ended, setEnded] = useState<'passed' | 'revealed' | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const dragRef = useRef<string | null>(null)
  const board = useRef<HTMLDivElement>(null)
  const checkRef = useRef<HTMLDivElement>(null)
  /** The card whose first button takes focus after a move, or 'check' once every card is placed. */
  const refocus = useRef<{ card: string } | 'check' | null>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  const hintId = `${uid}-hint`

  // Every message is a new node, so a repeat of the same words is still announced.
  function setMessage(m: MessageBody | null) {
    setMessageState(m ? { ...m, seq: ++seq.current } : null)
  }

  const places = [{ id: UNSORTED, label: 'Unsorted' }, ...challenge.slices]
  const placeLabel = (id: string) => places.find((p) => p.id === id)?.label ?? 'Unsorted'
  const unsorted = challenge.cards.filter((c) => placement[c.id] === UNSORTED).length

  // A moved card remounts in another list, so its buttons are new: put focus where the learner goes next.
  // The page does not scroll for the next unsorted card: it slides into the place of the one just moved.
  useEffect(() => {
    const to = refocus.current
    refocus.current = null
    if (!to) return
    if (to === 'check') checkRef.current?.querySelector('button')?.focus()
    else {
      const card = board.current?.querySelector(`[data-card-id="${CSS.escape(to.card)}"]`)
      card?.querySelector('button')?.focus({ preventScroll: true })
    }
  }, [placement])

  // Check goes away once passed or revealed, so move focus to the result.
  useEffect(() => {
    if (ended) statusRef.current?.focus()
  }, [ended])

  function move(cardId: string, place: string, followFocus: boolean) {
    const from = placement[cardId]
    if (ended || from === place) return
    const card = challenge.cards.find((c) => c.id === cardId)
    if (!card || !places.some((p) => p.id === place)) return
    if (followFocus) {
      const waiting = challenge.cards.filter((c) => placement[c.id] === UNSORTED)
      const at = waiting.findIndex((c) => c.id === cardId)
      const next = waiting[at + 1] ?? waiting[at - 1]
      refocus.current = from !== UNSORTED ? { card: cardId } : next ? { card: next.id } : 'check'
    }
    setPlacement((p) => moveCard(p, cardId, place))
    setWrong([])
    setMessage({ kind: 'move', text: `Moved ‘${card.text}’ to ${placeLabel(place)}.` })
  }

  function check() {
    if (ended || unsorted > 0) return
    const w = wrongSlices(challenge, placement)
    if (w.length === 0) {
      const xp = pass(challenge.id).xpGained
      play('correct')
      setWrong([])
      setMessage({ kind: 'pass', xp })
      setEnded('passed')
    } else {
      play('try-again')
      setWrong(w)
      setMessage({ kind: 'fail', names: w.map((id) => shortName(placeLabel(id))), attempt: fails + 1 })
      setFails(fails + 1)
    }
  }

  function reveal() {
    if (ended) return
    setPlacement(answerPlacement(challenge))
    setWrong([])
    setMessage({ kind: 'reveal' })
    setEnded('revealed')
  }

  function endDrag() {
    dragRef.current = null
    setDragging(null)
    setOver(null)
  }

  function onDragStart(e: DragEvent<HTMLLIElement>, cardId: string) {
    if (ended) return
    dragRef.current = cardId
    setDragging(cardId)
    e.dataTransfer?.setData(DRAG_TYPE, cardId)
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
  }

  function zoneHandlers(place: string) {
    return {
      onDragOver(e: DragEvent<HTMLElement>) {
        if (ended || !dragRef.current) return
        e.preventDefault()
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
        if (over !== place) setOver(place)
      },
      onDragLeave(e: DragEvent<HTMLElement>) {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setOver((o) => (o === place ? null : o))
      },
      onDrop(e: DragEvent<HTMLElement>) {
        if (ended || !dragRef.current) return
        e.preventDefault()
        const id = e.dataTransfer?.getData(DRAG_TYPE) || dragRef.current
        // Only a drag that started with focus inside the card moves focus.
        const inCard = document.activeElement?.closest('li')?.getAttribute('data-card-id') === id
        move(id, place, inCard)
        endDrag()
      },
    }
  }

  return (
    <div className={`${styles.page} ${split.wide}`}>
      <p className={styles.label}>
        Split the epic <span className={styles.sample}>Fictional sample scenario.</span>
      </p>
      <h1 tabIndex={-1} className={styles.title}>{challenge.title}</h1>

      <Panel className={`${styles.card} ${split.epicBox}`}>
        <h2 className={styles.h2}>The epic</h2>
        <p className={split.epic}>{challenge.epic}</p>
      </Panel>

      <h2 className={`${styles.h2} ${split.sortHeading}`}>Sort the cards into slices</h2>
      <p className={styles.instruction}>
        Press a slice on a card to move it there, or drag the card. Each slice should be something the customer can
        use from start to finish.
      </p>

      <div ref={board} className={split.board} data-dragging={dragging ? 'true' : undefined}>
        {places.map((place) => {
          const cards = challenge.cards.filter((c) => placement[c.id] === place.id)
          const headingId = `${uid}-h-${place.id}`
          const isWrong = wrong.includes(place.id)
          const isUnsorted = place.id === UNSORTED
          return (
            <section
              key={place.id}
              aria-labelledby={headingId}
              className={`${split.zone} ${isUnsorted ? split.unsorted : ''} ${isWrong ? split.zoneWrong : ''}`}
              data-drop-over={over === place.id ? 'true' : undefined}
              {...zoneHandlers(place.id)}
            >
              <h3 id={headingId} className={split.zoneTitle}>
                {place.label}
              </h3>
              {isUnsorted && cards.length > 0 && (
                <div className={split.key}>
                  <ul className={split.keyList} aria-label="The slices">
                    {challenge.slices.map((sl) => (
                      <li key={sl.id}>{sl.label}</li>
                    ))}
                  </ul>
                  <p className={split.left}>{`${cards.length} ${cards.length === 1 ? 'card' : 'cards'} left to sort.`}</p>
                </div>
              )}
              {isWrong && <p className={split.wrongText}>{WRONG_SLICE}</p>}
              {cards.length === 0 ? (
                <p className={split.empty}>{isUnsorted ? 'Every card is in a slice.' : 'No cards here yet.'}</p>
              ) : (
                <ul className={split.cards}>
                  {cards.map((card) => {
                    return (
                      <li
                        key={card.id}
                        data-card-id={card.id}
                        className={split.cardItem}
                        draggable={!ended}
                        data-dragging={dragging === card.id ? 'true' : undefined}
                        onDragStart={(e) => onDragStart(e, card.id)}
                        onDragEnd={endDrag}
                      >
                        <p className={split.cardText}>{card.text}</p>
                        {!ended && (
                          <div className={split.moves}>
                            {[...challenge.slices, places[0]]
                              .filter((p) => p.id !== place.id)
                              .map((p) => {
                                const name = p.id === UNSORTED ? 'Take out' : shortName(p.label)
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    aria-label={`${name}: ${card.text}`}
                                    className={`${ui.btn} ${split.moveButton}`}
                                    onClick={() => move(card.id, p.id, true)}
                                  >
                                    {name}
                                  </button>
                                )
                              })}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      <div role="status" ref={statusRef} tabIndex={-1} className={`${styles.status} ${split.status}`} data-testid="split-status">
        {message?.kind === 'move' && <p key={message.seq}>{message.text}</p>}
        {message?.kind === 'fail' && (
          <p key={message.seq} className={styles.badText}>
            <strong>Not quite.</strong> {failText(message.names, message.attempt)}
          </p>
        )}
        {message?.kind === 'pass' && (
          <>
            <p className={styles.okText}>
              <strong>Correct.</strong>
              {message.xp > 0 && <span className={styles.xp}>{`+${XP.challenge}`}</span>}
            </p>
            <p className={styles.explain}>{challenge.explain}</p>
          </>
        )}
        {message?.kind === 'reveal' && (
          <>
            <p>
              <strong>Here is the answer.</strong> No XP for this challenge.
            </p>
            <p className={styles.explain}>{challenge.explain}</p>
          </>
        )}
      </div>

      <div role="status" className={styles.badgeSlot}>
        {ended === 'passed' && badge && (
          <p className={styles.badge}>
            <strong>{`Badge earned: ${badge.name}`}</strong> {badge.reason}
          </p>
        )}
      </div>

      {!ended && (
        <div ref={checkRef} className={styles.actions}>
          <Button
            variant="primary"
            disabled={unsorted > 0}
            describedBy={unsorted > 0 ? hintId : undefined}
            onClick={check}
          >
            Check
          </Button>
          {unsorted > 0 && (
            <p id={hintId} className={styles.hint}>
              Place every card in a slice to check.
            </p>
          )}
          {fails >= 2 && (
            <Button variant="secondary" onClick={reveal}>
              Show the answer (no XP for this challenge)
            </Button>
          )}
        </div>
      )}
      <ChallengeLinks kind="split" id={challenge.id} />
    </div>
  )
}
