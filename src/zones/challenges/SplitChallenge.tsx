import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import type { SplitChallenge as SplitChallengeData } from '../../content/challenges'
import { XP } from '../../progress/game'
import { useSound } from '../../sound/sound'
import { Button, Panel } from '../../ui'
import { usePageTitle } from '../../layout/usePageTitle'
import { ChallengeLinks } from './ChallengeLinks'
import { UNSORTED, answerPlacement, moveCard, omitKey, startPlacement, wrongSlices } from './rules'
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
 * Split the epic: sort story cards into slices. Every card has a "Move to" select and a Move
 * button (keyboard and touch path: the select only chooses, the button commits) and can also be
 * dragged with a pointer (native HTML drag and drop). Both paths call the same move(), so they give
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
  // A place chosen in a card's select but not yet committed with Move. Cleared by any move.
  const [pending, setPending] = useState<Partial<Record<string, string>>>({})
  const [message, setMessageState] = useState<Message | null>(null)
  const seq = useRef(0)
  const [wrong, setWrong] = useState<string[]>([])
  const [fails, setFails] = useState(0)
  const [ended, setEnded] = useState<'passed' | 'revealed' | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const dragRef = useRef<string | null>(null)
  const selects = useRef(new Map<string, HTMLSelectElement>())
  const refocus = useRef<string | null>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  const hintId = `${uid}-hint`

  // Every message is a new node, so a repeat of the same words is still announced.
  function setMessage(m: MessageBody | null) {
    setMessageState(m ? { ...m, seq: ++seq.current } : null)
  }

  const places = [{ id: UNSORTED, label: 'Unsorted' }, ...challenge.slices]
  const placeLabel = (id: string) => places.find((p) => p.id === id)?.label ?? 'Unsorted'
  const unsorted = challenge.cards.filter((c) => placement[c.id] === UNSORTED).length

  // A card chosen with its select moves to another list and remounts there: put focus back on it.
  useEffect(() => {
    if (!refocus.current) return
    selects.current.get(refocus.current)?.focus()
    refocus.current = null
  }, [placement])

  // Check goes away once passed or revealed, so move focus to the result.
  useEffect(() => {
    if (ended) statusRef.current?.focus()
  }, [ended])

  function move(cardId: string, place: string, viaSelect: boolean) {
    if (ended || placement[cardId] === place) return
    const card = challenge.cards.find((c) => c.id === cardId)
    if (!card || !places.some((p) => p.id === place)) return
    if (viaSelect) refocus.current = cardId
    setPlacement((p) => moveCard(p, cardId, place))
    setPending((p) => omitKey(p, cardId))
    setWrong([])
    setMessage({ kind: 'move', text: `Moved ‘${card.text}’ to ${placeLabel(place)}.` })
  }

  /** The Move button: commits the place chosen in the card's select. */
  function commit(cardId: string) {
    if (ended) return
    const card = challenge.cards.find((c) => c.id === cardId)
    if (!card) return
    const place = pending[cardId] ?? placement[cardId]
    if (place === placement[cardId]) {
      setMessage({ kind: 'move', text: `‘${card.text}’ is already in ${placeLabel(place)}.` })
      return
    }
    move(cardId, place, true)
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
    setPending({})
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
        // Focus inside the dragged card (its select or Move button) follows the card to its new list.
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
        Use each card’s Move to list, or drag a card onto a slice. Each slice should be something the customer
        can use from start to finish.
      </p>

      <div className={split.board} data-dragging={dragging ? 'true' : undefined}>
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
              {isWrong && <p className={split.wrongText}>{WRONG_SLICE}</p>}
              {cards.length === 0 ? (
                <p className={split.empty}>{isUnsorted ? 'Every card is in a slice.' : 'No cards here yet.'}</p>
              ) : (
                <ul className={split.cards}>
                  {cards.map((card) => {
                    const selectId = `${uid}-sel-${card.id}`
                    const textId = `${uid}-text-${card.id}`
                    const labelId = `${uid}-label-${card.id}`
                    const buttonId = `${uid}-move-${card.id}`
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
                        <p id={textId} className={split.cardText}>
                          {card.text}
                        </p>
                        <label id={labelId} htmlFor={selectId} className={split.moveLabel}>
                          Move to
                        </label>
                        <div className={split.moveRow}>
                          <select
                            id={selectId}
                            name={`slice-${card.id}`}
                            aria-labelledby={`${labelId} ${textId}`}
                            ref={(el) => {
                              if (el) selects.current.set(card.id, el)
                              else selects.current.delete(card.id)
                            }}
                            className={split.select}
                            value={pending[card.id] ?? placement[card.id]}
                            disabled={ended !== null}
                            onChange={(e) => {
                              const value = e.target.value
                              setPending((p) => ({ ...p, [card.id]: value }))
                            }}
                          >
                            {places.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                          {!ended && (
                            <button
                              type="button"
                              id={buttonId}
                              aria-labelledby={`${buttonId} ${textId}`}
                              className={`${ui.btn} ${split.moveButton}`}
                              onClick={() => commit(card.id)}
                            >
                              Move
                            </button>
                          )}
                        </div>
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
        <div className={styles.actions}>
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
