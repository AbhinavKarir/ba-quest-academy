import { StrictMode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadChallenges, type PrioritiseChallenge as Prio, type SplitChallenge as Split } from '../../content/challenges'
import { __resetProgressMemoryForTests, defaultProgress, loadProgress, saveProgress, type Progress } from '../../progress/store'
import { ChallengePage } from './ChallengePage'

const play = vi.fn()
vi.mock('../../sound/sound', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../sound/sound')>()
  return {
    ...actual,
    useSound: () => ({ on: true, setOn() {}, music: 0.4, effects: 0.6, setMusic() {}, setEffects() {}, play }),
  }
})

const all = loadChallenges()
const splits = all.filter((c): c is Split => c.kind === 'split')
const prios = all.filter((c): c is Prio => c.kind === 'prioritise')

function renderAt(path: string, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/challenges/:id" element={<ChallengePage />} />
      </Routes>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}
function seed(p: Partial<Progress>) {
  saveProgress({ ...defaultProgress(), ...p })
}

afterEach(() => vi.useRealTimers())
beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  play.mockClear()
})

describe('SplitChallenge', () => {
  const s = splits[0]
  const places = () => ['Unsorted', ...s.slices.map((x) => x.label)]
  const label = (sliceId: string) => s.slices.find((x) => x.id === sliceId)!.label
  const text = (cardId: string) => s.cards.find((c) => c.id === cardId)!.text
  const select = (cardId: string) => screen.getByRole('combobox', { name: `Move to ${text(cardId)}` })
  const moveBtn = (cardId: string) => screen.getByRole('button', { name: `Move ${text(cardId)}` })
  const region = (name: string) => screen.getByRole('region', { name })
  const checkBtn = () => screen.getByRole('button', { name: 'Check' })
  const mainStatus = () => screen.getByTestId('split-status')

  /** Where every card sits, read from the page: region name to card ids. */
  function layout() {
    return Object.fromEntries(
      places().map((p) => [
        p,
        within(region(p))
          .queryAllByRole('listitem')
          .map((li) => li.getAttribute('data-card-id'))
          .sort(),
      ]),
    )
  }
  /** Keyboard path: choose a place in the card's select, then press its Move button. */
  function bySelect(cardId: string, place: string) {
    const value = [...select(cardId).querySelectorAll('option')].find((o) => o.textContent === place)!.value
    fireEvent.change(select(cardId), { target: { value } })
    fireEvent.click(moveBtn(cardId))
  }
  function byDrop(cardId: string, place: string) {
    const store: Record<string, string> = {}
    const dataTransfer = {
      setData: (k: string, v: string) => void (store[k] = v),
      getData: (k: string) => store[k] ?? '',
      effectAllowed: 'all',
      dropEffect: 'none',
      types: [] as string[],
    }
    const li = screen.getAllByRole('listitem').find((x) => x.getAttribute('data-card-id') === cardId)!
    fireEvent.dragStart(li, { dataTransfer })
    fireEvent.dragEnter(region(place), { dataTransfer })
    fireEvent.dragOver(region(place), { dataTransfer })
    fireEvent.drop(region(place), { dataTransfer })
    fireEvent.dragEnd(li, { dataTransfer })
  }
  function placeAll(answer: Record<string, string[]>) {
    for (const [sliceId, ids] of Object.entries(answer)) for (const id of ids) bySelect(id, label(sliceId))
  }
  /** The real answer with the first card of slice 1 swapped into slice 2. */
  function wrongAnswer() {
    const [a, b] = s.slices
    const moved = s.answer[a.id][0]
    return {
      ...s.answer,
      [a.id]: s.answer[a.id].slice(1),
      [b.id]: [...s.answer[b.id], moved],
    }
  }

  it('shows label, sample note, h1, epic, Unsorted with every card, slice regions and a disabled Check', () => {
    renderAt(`/challenges/${s.id}`)
    expect(screen.getByRole('heading', { level: 1, name: s.title })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByText('Split the epic')).toBeInTheDocument()
    expect(screen.getByText('Fictional sample scenario.')).toBeInTheDocument()
    expect(screen.getByText(s.epic)).toBeInTheDocument()
    expect(screen.queryByText(/Coming soon/)).not.toBeInTheDocument()
    expect(within(region('Unsorted')).getAllByRole('listitem')).toHaveLength(s.cards.length)
    for (const sl of s.slices) {
      expect(screen.getByRole('heading', { level: 3, name: sl.label })).toBeInTheDocument()
      expect(within(region(sl.label)).queryAllByRole('listitem')).toHaveLength(0)
    }
    for (const c of s.cards) {
      const sel = select(c.id)
      expect([...sel.querySelectorAll('option')].map((o) => o.textContent)).toEqual(places())
      expect((sel as HTMLSelectElement).selectedOptions[0].textContent).toBe('Unsorted')
    }
    expect(checkBtn()).toHaveAttribute('aria-disabled', 'true')
    expect(checkBtn()).toHaveAccessibleDescription('Place every card in a slice to check.')
  })

  it('each card select has its own name (L1)', () => {
    renderAt(`/challenges/${s.id}`)
    for (const c of s.cards) expect(select(c.id)).toHaveAttribute('name', `slice-${c.id}`)
  })

  it('choosing in the select moves nothing until Move; Move moves, announces and puts focus on that card’s select', () => {
    renderAt(`/challenges/${s.id}`)
    const card = s.cards[0].id
    const target = s.slices[1]
    expect(moveBtn(card).tagName).toBe('BUTTON')
    expect(moveBtn(card)).toHaveAttribute('type', 'button')
    const value = [...select(card).querySelectorAll('option')].find((o) => o.textContent === target.label)!.value
    fireEvent.change(select(card), { target: { value } })
    expect(within(region(target.label)).queryAllByRole('listitem')).toHaveLength(0)
    expect(mainStatus()).toHaveTextContent('')
    moveBtn(card).focus()
    fireEvent.click(moveBtn(card))
    expect(within(region(target.label)).getAllByRole('listitem')).toHaveLength(1)
    expect(mainStatus()).toHaveTextContent(`Moved ‘${text(card)}’ to ${target.label}.`)
    expect(mainStatus()).toHaveAttribute('role', 'status')
    expect(document.activeElement).toBe(select(card))
    expect((select(card) as HTMLSelectElement).selectedOptions[0].textContent).toBe(target.label)
    bySelect(card, 'Unsorted')
    expect(mainStatus()).toHaveTextContent(`Moved ‘${text(card)}’ to Unsorted.`)
    expect(within(region('Unsorted')).getAllByRole('listitem')).toHaveLength(s.cards.length)
    expect(document.activeElement).toBe(select(card))
  })

  it('Review Focus 1: the same moves by select and by drag and drop give identical state and announcements', () => {
    const [c0, c1, c2] = s.cards.map((c) => c.id)
    const [l0, l1, l2] = s.slices.map((x) => x.label)
    const moves: [string, string][] = [
      [c0, l0],
      [c1, l1],
      [c0, l2], // slice to slice
      [c2, l0],
      [c1, 'Unsorted'], // back out of a slice
      [c1, l2],
    ]
    const run = (how: typeof bySelect) => {
      const r = renderAt(`/challenges/${s.id}`)
      const said: string[] = []
      for (const [card, place] of moves) {
        how(card, place)
        said.push(mainStatus().textContent ?? '')
      }
      const state = layout()
      const values = s.cards.map((c) => (select(c.id) as HTMLSelectElement).value)
      r.unmount()
      return { state, said, values }
    }
    const viaSelect = run(bySelect)
    const viaDrop = run(byDrop)
    expect(viaDrop).toEqual(viaSelect)
    expect(viaSelect.state[l2]).toEqual([c0, c1].sort())
    expect(viaSelect.said[4]).toBe(`Moved ‘${text(c1)}’ to Unsorted.`)
  })

  it('every card can be moved into every slice and back out using selects only', () => {
    renderAt(`/challenges/${s.id}`)
    for (const c of s.cards) {
      for (const sl of s.slices) {
        bySelect(c.id, sl.label)
        expect(within(region(sl.label)).getAllByRole('listitem').map((li) => li.getAttribute('data-card-id'))).toContain(c.id)
      }
      bySelect(c.id, 'Unsorted')
    }
    expect(within(region('Unsorted')).getAllByRole('listitem')).toHaveLength(s.cards.length)
  })

  it('highlights a drop target while a card is dragged over it', () => {
    renderAt(`/challenges/${s.id}`)
    const li = screen.getAllByRole('listitem')[0]
    const target = region(s.slices[0].label)
    const dataTransfer = { setData() {}, getData: () => '', effectAllowed: 'all', dropEffect: 'none', types: [] }
    fireEvent.dragStart(li, { dataTransfer })
    fireEvent.dragOver(target, { dataTransfer })
    expect(target).toHaveAttribute('data-drop-over', 'true')
    fireEvent.dragEnd(li, { dataTransfer })
    expect(target).not.toHaveAttribute('data-drop-over')
  })

  it('Move with the current place selected says the card is already there and moves nothing', () => {
    renderAt(`/challenges/${s.id}`)
    const card = s.cards[0].id
    fireEvent.click(moveBtn(card))
    expect(mainStatus()).toHaveTextContent(`‘${text(card)}’ is already in Unsorted.`)
    expect(within(region('Unsorted')).getAllByRole('listitem')).toHaveLength(s.cards.length)
  })

  it('after a drag the select shows the new place, and focus inside the dragged card returns to its select', () => {
    renderAt(`/challenges/${s.id}`)
    const card = s.cards[1].id
    // A pending choice that the drag overrides.
    fireEvent.change(select(card), { target: { value: s.slices[2].id } })
    select(card).focus()
    byDrop(card, s.slices[0].label)
    expect((select(card) as HTMLSelectElement).value).toBe(s.slices[0].id)
    expect(document.activeElement).toBe(select(card))
    expect(within(region(s.slices[0].label)).getAllByRole('listitem')).toHaveLength(1)
  })

  it('names two wrong slices together', () => {
    renderAt(`/challenges/${s.id}`)
    const [a, b, c] = s.slices
    // Swap the first card of slice 1 with the first card of slice 3.
    const fromA = s.answer[a.id][0]
    const fromC = s.answer[c.id][0]
    const answer = {
      [a.id]: [...s.answer[a.id].filter((x) => x !== fromA), fromC],
      [b.id]: s.answer[b.id],
      [c.id]: [...s.answer[c.id].filter((x) => x !== fromC), fromA],
    }
    placeAll(answer)
    fireEvent.click(checkBtn())
    const prefix = (l: string) => l.split(':')[0]
    expect(mainStatus()).toHaveTextContent(
      `Not quite. ${prefix(a.label)} and ${prefix(c.label)} each have a card that belongs elsewhere.`,
    )
  })

  it('a wrong Check shows per-slice feedback and a summary, awards nothing; Show the answer after two', () => {
    renderAt(`/challenges/${s.id}`)
    placeAll(wrongAnswer())
    expect(checkBtn()).not.toHaveAttribute('aria-disabled')
    fireEvent.click(checkBtn())
    const b = s.slices[1]
    expect(within(region(b.label)).getByText('This slice has a card that belongs elsewhere.')).toBeInTheDocument()
    expect(within(region(s.slices[0].label)).queryByText('This slice has a card that belongs elsewhere.')).toBeNull()
    const prefix = (l: string) => l.split(':')[0]
    expect(mainStatus()).toHaveTextContent(`Not quite. ${prefix(b.label)} has a card that belongs elsewhere.`)
    expect(mainStatus()).not.toHaveTextContent('You can now show the answer.')
    expect(loadProgress().challengesDone).toEqual([])
    expect(screen.queryByRole('button', { name: /Show the answer/ })).toBeNull()
    fireEvent.click(checkBtn())
    expect(mainStatus()).toHaveTextContent(
      `Not quite. ${prefix(b.label)} has a card that belongs elsewhere. You can now show the answer.`,
    )
    expect(loadProgress().xp).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Show the answer (no XP for this challenge)' }))
    expect(layout()).toEqual(
      Object.fromEntries([['Unsorted', []], ...s.slices.map((x) => [x.label, [...s.answer[x.id]].sort()])]),
    )
    expect(mainStatus()).toHaveTextContent(s.explain)
    expect(mainStatus()).not.toHaveTextContent('+15')
    expect(document.activeElement).toBe(mainStatus())
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Show the answer/ })).toBeNull()
    expect(screen.queryByText('This slice has a card that belongs elsewhere.')).toBeNull()
    s.cards.forEach((c) => expect(select(c.id)).toBeDisabled())
    expect(loadProgress().xp).toBe(0)
    expect(loadProgress().challengesDone).toEqual([])
  })

  it('moving a card after a wrong Check clears the per-slice feedback', () => {
    renderAt(`/challenges/${s.id}`)
    placeAll(wrongAnswer())
    fireEvent.click(checkBtn())
    expect(screen.getByText('This slice has a card that belongs elsewhere.')).toBeInTheDocument()
    bySelect(s.answer[s.slices[0].id][0], s.slices[0].label)
    expect(screen.queryByText('This slice has a card that belongs elsewhere.')).toBeNull()
  })

  it('a right Check passes: +15 once, plays correct, explanation, focus on the status, controls locked', () => {
    renderAt(`/challenges/${s.id}`, true)
    placeAll(s.answer)
    fireEvent.click(checkBtn())
    expect(mainStatus()).toHaveTextContent('Correct.')
    expect(mainStatus()).toHaveTextContent('+15')
    expect(mainStatus()).toHaveTextContent(s.explain)
    expect(document.activeElement).toBe(mainStatus())
    expect(play).toHaveBeenCalledWith('correct')
    expect(loadProgress().xp).toBe(15)
    expect(loadProgress().challengesDone).toEqual([s.id])
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
    s.cards.forEach((c) => expect(select(c.id)).toBeDisabled())
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull()
    screen.getAllByRole('listitem').forEach((li) => expect(li).toHaveAttribute('draggable', 'false'))
  })

  it('a done challenge passed again earns nothing', () => {
    seed({ challengesDone: [s.id], xp: 15 })
    renderAt(`/challenges/${s.id}`)
    placeAll(s.answer)
    fireEvent.click(checkBtn())
    expect(mainStatus()).toHaveTextContent(s.explain)
    expect(mainStatus()).not.toHaveTextContent('+15')
    expect(loadProgress().xp).toBe(15)
  })

  it('the fifth pass shows the badge line in a status region', () => {
    const others = all.filter((c) => c.id !== s.id).slice(0, 4).map((c) => c.id)
    seed({ challengesDone: others })
    renderAt(`/challenges/${s.id}`)
    placeAll(s.answer)
    fireEvent.click(checkBtn())
    expect(screen.getByText(/Badge earned: Challenger/).closest('[role=status]')).not.toBeNull()
  })

  it('links Back, and Next to the next split challenge; hides Next on the last', () => {
    const { unmount } = renderAt(`/challenges/${s.id}`)
    expect(screen.getByRole('link', { name: 'Back to challenges' })).toHaveAttribute('href', '#/challenges')
    expect(screen.getByRole('link', { name: 'Next challenge' })).toHaveAttribute('href', `#/challenges/${splits[1].id}`)
    unmount()
    renderAt(`/challenges/${splits[splits.length - 1].id}`)
    expect(screen.queryByRole('link', { name: 'Next challenge' })).toBeNull()
  })
})

describe('PrioritiseChallenge', () => {
  const p = prios[0]
  const total = p.items.reduce((n, i) => n + i.points, 0)
  const group = (id: string) => {
    const item = p.items.find((i) => i.id === id)!
    return screen.getByRole('group', { name: `${item.text} (${item.points} points)` })
  }
  const pick = (id: string, choice: 'Must' | 'Should' | 'Could' | 'Won’t') =>
    fireEvent.click(within(group(id)).getByRole('radio', { name: choice }))
  const checkBtn = () => screen.getByRole('button', { name: 'Check' })
  const meter = () => screen.getByTestId('prioritise-meter')
  const result = () => screen.getByTestId('prioritise-status')
  const allAs = (choice: 'Must' | 'Should' | 'Could' | 'Won’t') => p.items.forEach((i) => pick(i.id, choice))

  it('shows label, sample note, h1, brief, MoSCoW line, capacity, a fieldset per item, meter and disabled Check', () => {
    renderAt(`/challenges/${p.id}`)
    expect(screen.getByRole('heading', { level: 1, name: p.title })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByText('Prioritise the backlog')).toBeInTheDocument()
    expect(screen.getByText('Fictional sample scenario.')).toBeInTheDocument()
    expect(screen.getByText(p.brief)).toBeInTheDocument()
    expect(
      screen.getByText("Must: cannot go without it this time. Should: important but can wait. Could: nice to have. Won’t: not this time."),
    ).toBeInTheDocument()
    expect(screen.getByText(`Capacity: ${p.capacity} points.`)).toBeInTheDocument()
    for (const i of p.items) {
      expect(within(group(i.id)).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual([
        'must',
        'should',
        'could',
        'wont',
      ])
      expect(within(group(i.id)).getByRole('radio', { name: 'Won’t' })).toBeInTheDocument()
    }
    expect(meter()).toHaveTextContent(`Musts: 0 of ${p.capacity} points.`)
    // L15: the meter is plain text; only crossing capacity is announced (see below).
    expect(meter()).not.toHaveAttribute('role')
    expect(meter()).not.toHaveAttribute('aria-live')
    expect(checkBtn()).toHaveAttribute('aria-disabled', 'true')
    expect(checkBtn()).toHaveAccessibleDescription('Give every item a priority to check.')
    expect(screen.queryByText(/Coming soon/)).not.toBeInTheDocument()
  })

  it('announces only when the Musts go over capacity or back within it, not on every change (L15)', () => {
    vi.useFakeTimers()
    renderAt(`/challenges/${p.id}`)
    const region = screen.getByTestId('prioritise-capacity')
    expect(region).toHaveAttribute('role', 'status')
    expect(region).toBeEmptyDOMElement()
    const [a] = p.items
    pick(a.id, 'Must')
    act(() => { vi.advanceTimersByTime(60) })
    expect(region).toBeEmptyDOMElement()
    allAs('Must')
    act(() => { vi.advanceTimersByTime(60) })
    // Said once, at the pick that crossed capacity; further Musts while over say nothing new.
    expect(region).toHaveTextContent(/^Musts are over capacity by \d+ points\.$/)
    const said = region.textContent
    pick(p.items[0].id, 'Should')
    pick(p.items[0].id, 'Must')
    act(() => { vi.advanceTimersByTime(60) })
    expect(region.textContent).toBe(said)
    allAs('Could')
    act(() => { vi.advanceTimersByTime(60) })
    expect(region).toHaveTextContent('Musts are back within capacity.')
  })

  it('the meter counts Must points as they change', () => {
    renderAt(`/challenges/${p.id}`)
    const [a, b] = p.items
    pick(a.id, 'Must')
    expect(meter()).toHaveTextContent(`Musts: ${a.points} of ${p.capacity} points.`)
    pick(b.id, 'Must')
    expect(meter()).toHaveTextContent(`Musts: ${a.points + b.points} of ${p.capacity} points.`)
    pick(a.id, 'Could')
    expect(meter()).toHaveTextContent(`Musts: ${b.points} of ${p.capacity} points.`)
  })

  it('Review Focus 2: Musts over capacity say by how much, award nothing, and can be fixed', () => {
    renderAt(`/challenges/${p.id}`)
    allAs('Must')
    expect(meter()).toHaveTextContent(`Musts: ${total} of ${p.capacity} points. ${total - p.capacity} over.`)
    expect(checkBtn()).not.toHaveAttribute('aria-disabled')
    fireEvent.click(checkBtn())
    expect(result()).toHaveTextContent(`Musts exceed capacity by ${total - p.capacity} points.`)
    expect(loadProgress().challengesDone).toEqual([])
    // Fix it: only the required items stay Must.
    p.items.filter((i) => !p.requiredMust.includes(i.id)).forEach((i) => pick(i.id, "Won’t"))
    expect(result()).toHaveTextContent('')
    fireEvent.click(checkBtn())
    expect(result()).toHaveTextContent('Correct.')
    expect(loadProgress().xp).toBe(15)
  })

  it('a required item that is not Must is reported, and nothing is awarded', () => {
    renderAt(`/challenges/${p.id}`)
    allAs('Could')
    fireEvent.click(checkBtn())
    expect(result()).toHaveTextContent("Something the brief says is essential isn’t a Must.")
    expect(loadProgress().xp).toBe(0)
    expect(checkBtn()).toBeInTheDocument()
  })

  it('a pass gives +15 once, plays correct, shows each must reason and the explanation, and locks the radios', () => {
    renderAt(`/challenges/${p.id}`, true)
    allAs("Won’t")
    p.requiredMust.forEach((id) => pick(id, 'Must'))
    fireEvent.click(checkBtn())
    expect(result()).toHaveTextContent('Correct.')
    expect(result()).toHaveTextContent('+15')
    expect(result()).toHaveTextContent(p.explain)
    expect(document.activeElement).toBe(result())
    expect(play).toHaveBeenCalledWith('correct')
    expect(loadProgress().xp).toBe(15)
    expect(loadProgress().challengesDone).toEqual([p.id])
    for (const i of p.items) {
      if (i.mustReason) expect(within(group(i.id)).getByText(i.mustReason)).toBeInTheDocument()
    }
    screen.getAllByRole('radio').forEach((r) => expect(r).toBeDisabled())
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  })

  it('a done challenge passed again earns nothing', () => {
    seed({ challengesDone: [p.id], xp: 15 })
    renderAt(`/challenges/${p.id}`)
    allAs("Won’t")
    p.requiredMust.forEach((id) => pick(id, 'Must'))
    fireEvent.click(checkBtn())
    expect(result()).toHaveTextContent(p.explain)
    expect(result()).not.toHaveTextContent('+15')
    expect(loadProgress().xp).toBe(15)
  })

  it('keeps an empty badge status region and links Back and Next', () => {
    renderAt(`/challenges/${p.id}`)
    expect(screen.getAllByRole('status').some((e) => e.textContent === '')).toBe(true)
    expect(screen.getByRole('link', { name: 'Back to challenges' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Next challenge' })).toHaveAttribute('href', `#/challenges/${prios[1].id}`)
  })
})
