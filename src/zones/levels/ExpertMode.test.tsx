import { StrictMode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadExpert } from '../../content/levels'
import {
  __resetProgressMemoryForTests,
  defaultProgress,
  loadProgress,
  saveProgress,
  type Progress,
} from '../../progress/store'
import { ExpertMode } from './ExpertMode'
import { LessonPlayer } from './LessonPlayer'

const play = vi.fn()
vi.mock('../../sound/sound', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../sound/sound')>()
  return {
    ...actual,
    useSound: () => ({
      on: true,
      setOn() {},
      music: 0.4,
      effects: 0.6,
      setMusic() {},
      setEffects() {},
      play,
    }),
  }
})

const expert = loadExpert()
const items = expert.items
const n = items.length

function renderPage(strict = false) {
  const tree = (
    <MemoryRouter initialEntries={['/levels/expert']}>
      <Routes>
        <Route path="/levels/expert" element={<ExpertMode />} />
        <Route path="/levels/:id" element={<LessonPlayer />} />
      </Routes>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}

function seed(p: Partial<Progress>) {
  saveProgress({ ...defaultProgress(), ...p })
}

const checkBtn = () => screen.getByRole('button', { name: 'Check' })
const optText = (i: number, correct: boolean) => {
  const it = items[i]
  const o = correct ? it.options.find((x) => x.id === it.answer)! : it.options.find((x) => x.id !== it.answer)!
  return o.text
}
const pick = (i: number, correct: boolean) => fireEvent.click(screen.getByLabelText(optText(i, correct)))
function answer(i: number, correct: boolean) {
  pick(i, correct)
  fireEvent.click(checkBtn())
}
const nextBtn = (last = false) => screen.getByRole('button', { name: last ? 'See your score' : 'Next' })
const h2s = () => screen.getAllByRole('heading', { level: 2 })

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  play.mockClear()
})

describe('ExpertMode', () => {
  it('shows the title, intro, sample note and the backlog as a numbered list', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Expert mode' })).toBeInTheDocument()
    expect(screen.getByText(expert.intro)).toBeInTheDocument()
    expect(
      screen.getByText('Fictional sample backlog. The coach does not check these.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'The backlog' })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'The backlog' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(n)
    rows.forEach((row, i) => expect(row).toHaveTextContent(items[i].story))
    expect(list.tagName).toBe('OL')
  })

  it('shows one item at a time as a radio group with a disabled Check', () => {
    renderPage()
    expect(h2s().map((h) => h.textContent)).toContain(`Story 1 of ${n}`)
    const group = screen.getByRole('group', { name: 'What is the main defect, if any?' })
    expect(within(group).getAllByRole('radio')).toHaveLength(items[0].options.length)
    expect(checkBtn()).toHaveAttribute('aria-disabled', 'true')
    expect(checkBtn()).toHaveAccessibleDescription('Choose an answer to check.')
    pick(0, true)
    expect(checkBtn()).not.toHaveAttribute('aria-disabled')
  })

  it('a correct first answer shows Correct., the explanation, +10, plays correct, saves XP once, and focuses the status', () => {
    renderPage()
    answer(0, true)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Correct.')
    expect(status).toHaveTextContent(items[0].explain)
    expect(status).toHaveTextContent('+10')
    expect(document.activeElement).toBe(status)
    expect(play).toHaveBeenCalledWith('correct')
    expect(loadProgress().xp).toBe(10)
    expect(loadProgress().expertDone).toEqual([items[0].id])
    expect(screen.queryByRole('button', { name: 'Check' })).not.toBeInTheDocument()
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  })

  it('a wrong answer shows Not quite. and the explanation, with no XP', () => {
    renderPage()
    answer(0, false)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Not quite.')
    expect(status).toHaveTextContent(items[0].explain)
    expect(status).not.toHaveTextContent('+10')
    expect(screen.getByText(optText(0, false)).closest('label')).toHaveTextContent('Your answer')
    expect(screen.getByText(optText(0, true)).closest('label')).toHaveTextContent('Correct answer')
    expect(play).toHaveBeenCalledExactlyOnceWith('try-again')
    expect(loadProgress().xp).toBe(0)
    expect(loadProgress().expertDone).toEqual([])
  })

  it('Next moves to the next story and focuses its heading', () => {
    renderPage()
    answer(0, true)
    fireEvent.click(nextBtn())
    const h = screen.getByRole('heading', { level: 2, name: `Story 2 of ${n}` })
    expect(document.activeElement).toBe(h)
    expect(checkBtn()).toHaveAttribute('aria-disabled', 'true')
  })

  it('under StrictMode the first render does not move focus', () => {
    renderPage(true)
    expect(document.activeElement).toBe(document.body)
  })

  it('marks done items in the backlog and says "Done earlier." on revisit, with no repeat XP', () => {
    seed({ expertDone: [items[0].id], xp: 10 })
    renderPage()
    const rows = within(screen.getByRole('list', { name: 'The backlog' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Done')
    expect(rows[1]).not.toHaveTextContent('Done')
    expect(screen.getByText('Done earlier.')).toBeInTheDocument()
    answer(0, true)
    expect(screen.getByRole('status')).not.toHaveTextContent('+10')
    expect(play).toHaveBeenCalledWith('correct')
    expect(loadProgress().xp).toBe(10)
  })

  it('finishing shows the score, the total done, and Start again keeps progress', () => {
    renderPage()
    for (let i = 0; i < n; i++) {
      answer(i, i !== 1) // item 2 wrong
      fireEvent.click(nextBtn(i === n - 1))
    }
    expect(screen.getByText(`You got ${n - 1} of ${n} right.`)).toBeInTheDocument()
    expect(screen.getByText(`Done in total: ${n - 1} of ${n}.`)).toBeInTheDocument()
    expect(screen.queryByText(/Badge earned/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to your quest' })).toHaveAttribute('href', '#/levels')
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }))
    expect(screen.getByRole('heading', { level: 2, name: `Story 1 of ${n}` })).toBeInTheDocument()
    expect(loadProgress().expertDone).toHaveLength(n - 1)
  })

  it('earning the last item shows the badge and plays badge', () => {
    seed({ expertDone: items.slice(0, n - 1).map((i) => i.id), xp: 10 * (n - 1) })
    renderPage()
    for (let i = 0; i < n; i++) {
      answer(i, true)
      fireEvent.click(nextBtn(i === n - 1))
    }
    expect(screen.getByText(`Badge earned: ${expert.badge.name}`)).toBeInTheDocument()
    expect(screen.getByText(expert.badge.reason)).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('badge')
    expect(loadProgress().badges).toContain(expert.badge.id)
    // Starting again does not earn it twice.
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }))
    expect(screen.queryByText(/Badge earned/)).not.toBeInTheDocument()
  })
})
