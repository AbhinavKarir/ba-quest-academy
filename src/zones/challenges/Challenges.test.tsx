import { StrictMode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadChallenges, type FixChallenge as Fix, type SpotChallenge as Spot } from '../../content/challenges'
import {
  __resetProgressMemoryForTests,
  defaultProgress,
  loadProgress,
  saveProgress,
  type Progress,
} from '../../progress/store'
import { ChallengeHub } from './ChallengeHub'
import { ChallengePage } from './ChallengePage'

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

const all = loadChallenges()
const fixes = all.filter((c): c is Fix => c.kind === 'fix')
const spots = all.filter((c): c is Spot => c.kind === 'spot')
const stub = fixes.find((c) => c.id === 'stub-reason')!
const GOOD =
  'As a self-employed tutor, I want to deposit a cheque by taking a photo of it, so that I can avoid taking time off work to visit a branch.'

function renderAt(path: string, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/challenges" element={<ChallengeHub />} />
        <Route path="/challenges/:id" element={<ChallengePage />} />
      </Routes>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}
function seed(p: Partial<Progress>) {
  saveProgress({ ...defaultProgress(), ...p })
}

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  play.mockClear()
})
afterEach(() => vi.useRealTimers())

describe('ChallengeHub', () => {
  it('shows h1, lede, progress and four groups in order with every challenge as a link', () => {
    renderAt('/challenges')
    expect(screen.getByRole('heading', { level: 1, name: 'Challenges' })).toBeInTheDocument()
    expect(screen.getByText('Short practice rounds. Each one you finish earns XP.')).toBeInTheDocument()
    expect(screen.getByText(`0 of ${all.length} done.`)).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Fix the story',
      'Spot the problem',
      'Split the epic',
      'Prioritise the backlog',
    ])
    for (const c of all) {
      expect(screen.getByRole('link', { name: new RegExp(c.title) })).toHaveAttribute(
        'href',
        `#/challenges/${c.id}`,
      )
    }
  })

  it('marks done challenges with the text "Done" and counts them', () => {
    seed({ challengesDone: [stub.id, spots[0].id] })
    renderAt('/challenges')
    expect(screen.getByText(`2 of ${all.length} done.`)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: new RegExp(stub.title) })).toHaveTextContent('Done')
    expect(screen.getByRole('link', { name: new RegExp(fixes[1].title) })).not.toHaveTextContent('Done')
  })
})

describe('ChallengePage dispatch', () => {
  it('shows NotFound for an unknown id', () => {
    renderAt('/challenges/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })
  it('opens the split and prioritise pages (no coming-soon panel)', () => {
    const split = all.find((c) => c.kind === 'split')!
    const { unmount } = renderAt(`/challenges/${split.id}`)
    expect(screen.getByRole('heading', { level: 1, name: split.title })).toBeInTheDocument()
    expect(screen.getByText('Split the epic')).toBeInTheDocument()
    expect(screen.queryByText(/Coming soon/)).not.toBeInTheDocument()
    unmount()
    const prio = all.find((c) => c.kind === 'prioritise')!
    renderAt(`/challenges/${prio.id}`)
    expect(screen.getByRole('heading', { level: 1, name: prio.title })).toBeInTheDocument()
    expect(screen.getByText('Prioritise the backlog')).toBeInTheDocument()
    expect(screen.queryByText(/Coming soon/)).not.toBeInTheDocument()
  })
})

describe('FixChallenge', () => {
  it('shows title, label, sample note, prompt, instruction, prefilled textarea and live coach', () => {
    renderAt(`/challenges/${stub.id}`)
    expect(screen.getByRole('heading', { level: 1, name: stub.title })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByText('Fix the story')).toBeInTheDocument()
    expect(screen.getByText('Fictional sample scenario.')).toBeInTheDocument()
    expect(screen.getByText(stub.prompt)).toBeInTheDocument()
    expect(screen.getByText('Rewrite the story until the coach passes it.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Your story' })).toHaveValue(stub.starter)
    expect(screen.getByTestId('coach-summary')).toHaveTextContent(/to fix/)
  })

  it('the coach heading is an h2 under the page h1 (no skipped level)', () => {
    renderAt(`/challenges/${stub.id}`)
    const summary = screen.getByTestId('coach-summary')
    expect(summary.tagName).toBe('H2')
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0)
  })

  it('keeps an empty badge status region mounted before any badge', () => {
    renderAt(`/challenges/${stub.id}`)
    expect(screen.getAllByRole('status').some((e) => e.textContent === '' )).toBe(true)
  })

  it('records nothing until Check; a failing Check records nothing and focuses the story box (B12)', () => {
    renderAt(`/challenges/${stub.id}`)
    fireEvent.change(screen.getByRole('textbox', { name: 'Your story' }), { target: { value: GOOD } })
    expect(loadProgress().challengesDone).toEqual([])
    fireEvent.change(screen.getByRole('textbox', { name: 'Your story' }), { target: { value: 'nope' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    expect(loadProgress().challengesDone).toEqual([])
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Your story' }))
  })

  it('a passing Check awards +15 once, plays correct, and shows the explanation', () => {
    renderAt(`/challenges/${stub.id}`)
    fireEvent.change(screen.getByRole('textbox', { name: 'Your story' }), { target: { value: GOOD } })
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    expect(loadProgress().xp).toBe(15)
    expect(loadProgress().challengesDone).toEqual([stub.id])
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('+15')
    expect(screen.getByText(stub.explain)).toBeInTheDocument()
    expect(screen.getByText('Challenge passed.')).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('correct')
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    expect(loadProgress().xp).toBe(15)
    expect(screen.getByText(stub.explain)).toBeInTheDocument()
  })

  it('on a done challenge, the explanation appears after a passing Check but earns nothing', () => {
    seed({ challengesDone: [stub.id], xp: 15 })
    renderAt(`/challenges/${stub.id}`)
    expect(screen.queryByText(stub.explain)).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your story' }), { target: { value: GOOD } })
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    expect(loadProgress().xp).toBe(15)
    expect(screen.getByText(stub.explain)).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('correct')
  })

  it('does not award under StrictMode twice', () => {
    renderAt(`/challenges/${stub.id}`, true)
    fireEvent.change(screen.getByRole('textbox', { name: 'Your story' }), { target: { value: GOOD } })
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    expect(loadProgress().xp).toBe(15)
  })

  it('a mustClear rule is a blocking finding and the page links Back and Next', () => {
    const gated = fixes.find((c) => c.id === 'two-in-one')!
    renderAt(`/challenges/${gated.id}`)
    expect(screen.getAllByText('Fix this to continue').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Back to challenges' })).toHaveAttribute('href', '#/challenges')
    expect(screen.getByRole('link', { name: 'Next challenge' })).toHaveAttribute(
      'href',
      `#/challenges/${fixes[fixes.indexOf(gated) + 1].id}`,
    )
  })

  it('hides Next on the last fix challenge', () => {
    renderAt(`/challenges/${fixes[fixes.length - 1].id}`)
    expect(screen.queryByRole('link', { name: 'Next challenge' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to challenges' })).toBeInTheDocument()
  })

  it('the fifth pass earns the Challenger badge, plays badge ~600ms later, and clears the timer on unmount', () => {
    vi.useFakeTimers()
    seed({ challengesDone: [spots[0].id, spots[1].id, spots[2].id, spots[3].id] })
    const { unmount } = renderAt(`/challenges/${stub.id}`)
    fireEvent.change(screen.getByRole('textbox', { name: 'Your story' }), { target: { value: GOOD } })
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    expect(screen.getByText(/Badge earned: Challenger/).closest('[role=status]')).not.toBeNull()
    expect(screen.getByText(stub.explain).closest('[aria-live=polite]')).not.toBeNull()
    expect(play).not.toHaveBeenCalledWith('badge')
    act(() => void vi.advanceTimersByTime(700))
    expect(play).toHaveBeenCalledWith('badge')
    unmount()
  })

  it('unmounting before the badge delay cancels the badge sound', () => {
    vi.useFakeTimers()
    seed({ challengesDone: [spots[0].id, spots[1].id, spots[2].id, spots[3].id] })
    const { unmount } = renderAt(`/challenges/${stub.id}`)
    fireEvent.change(screen.getByRole('textbox', { name: 'Your story' }), { target: { value: GOOD } })
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    unmount()
    act(() => void vi.advanceTimersByTime(1000))
    expect(play).not.toHaveBeenCalledWith('badge')
  })

})

describe('FixChallenge drafts', () => {
  const box = () => screen.getByRole('textbox', { name: 'Your story' })

  it('keeps the rewrite after leaving the challenge and coming back', () => {
    const first = renderAt(`/challenges/${stub.id}`)
    fireEvent.change(box(), { target: { value: 'As a tutor, I want' } })
    first.unmount()
    renderAt(`/challenges/${stub.id}`)
    expect(box()).toHaveValue('As a tutor, I want')
  })

  it('opening a Fix challenge drops drafts for challenges that no longer exist (round 1)', () => {
    const d = { story: 'old', criteria: '' }
    seed({ drafts: { 'fix:gone': d, [`fix:${stub.id}`]: d } })
    renderAt(`/challenges/${stub.id}`)
    expect(Object.keys(loadProgress().drafts)).toEqual([`fix:${stub.id}`])
  })

  it('a pass clears the draft, so the next visit starts from the broken story', () => {
    const first = renderAt(`/challenges/${stub.id}`)
    fireEvent.change(box(), { target: { value: GOOD } })
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    first.unmount()
    expect(loadProgress().drafts).toEqual({})
    renderAt(`/challenges/${stub.id}`)
    expect(box()).toHaveValue(stub.starter)
  })
})

describe('SpotChallenge', () => {
  const s = spots[0]
  const right = () => s.options.find((o) => o.id === s.answer)!
  const wrong = () => s.options.find((o) => o.id !== s.answer)!
  const checkBtn = () => screen.getByRole('button', { name: 'Check' })

  it('shows title, label, story, radio group and a disabled Check with a hint', () => {
    renderAt(`/challenges/${s.id}`)
    expect(screen.getByRole('heading', { level: 1, name: s.title })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByText('Spot the problem')).toBeInTheDocument()
    expect(screen.getByText('Fictional sample scenario.')).toBeInTheDocument()
    expect(screen.getByText(s.story)).toBeInTheDocument()
    const group = screen.getByRole('group', { name: 'What is the main problem, if any?' })
    expect(within(group).getAllByRole('radio')).toHaveLength(s.options.length)
    expect(checkBtn()).toHaveAttribute('aria-disabled', 'true')
    expect(checkBtn()).toHaveAccessibleDescription('Choose an answer to check.')
  })

  it('a correct answer shows Correct., explanation, +15, focuses the status, plays correct and saves once', () => {
    renderAt(`/challenges/${s.id}`)
    fireEvent.click(screen.getByLabelText(right().text))
    fireEvent.click(checkBtn())
    const status = screen.getAllByRole('status')[0]
    expect(status).toHaveTextContent('Correct.')
    expect(status).toHaveTextContent(s.explain)
    expect(status).toHaveTextContent('+15')
    expect(document.activeElement).toBe(status)
    expect(play).toHaveBeenCalledWith('correct')
    expect(loadProgress().xp).toBe(15)
    expect(screen.getByText('Correct answer')).toBeInTheDocument()
    screen.getAllByRole("radio").forEach((r) => expect(r).toBeDisabled())
  })

  it('a wrong answer shows Not quite. with tags and records nothing; Try again clears the choice; a later right answer records nothing', () => {
    renderAt(`/challenges/${s.id}`)
    fireEvent.click(screen.getByLabelText(wrong().text))
    fireEvent.click(checkBtn())
    const status = screen.getAllByRole('status')[0]
    expect(status).toHaveTextContent('Not quite.')
    expect(status).toHaveTextContent(s.explain)
    expect(status).not.toHaveTextContent('+15')
    expect(screen.getByText('Your answer')).toBeInTheDocument()
    expect(screen.getByText('Correct answer')).toBeInTheDocument()
    expect(loadProgress().challengesDone).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getAllByRole('radio').some((r) => (r as HTMLInputElement).checked)).toBe(false)
    // B11: focus goes to the first answer, not to the Check button that is off until one is chosen.
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[0])
    expect(screen.queryByText('Your answer')).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText(right().text))
    fireEvent.click(checkBtn())
    expect(loadProgress().xp).toBe(0)
    expect(loadProgress().challengesDone).toEqual([])
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('Correct. No XP because the answer was shown.')
    expect(screen.getAllByRole('status')[0]).not.toHaveTextContent('+15')
    expect(play.mock.calls.map((c) => c[0])).toEqual(['try-again', 'correct'])
  })

  it('after a reveal, the answer stays shown-for-this-visit; a new visit can still award', () => {
    const { unmount } = renderAt(`/challenges/${s.id}`)
    fireEvent.click(screen.getByLabelText(wrong().text))
    fireEvent.click(checkBtn())
    unmount()
    renderAt(`/challenges/${s.id}`)
    fireEvent.click(screen.getByLabelText(right().text))
    fireEvent.click(checkBtn())
    expect(loadProgress().xp).toBe(15)
    expect(loadProgress().challengesDone).toEqual([s.id])
    expect(screen.getAllByRole('status')[0]).not.toHaveTextContent('No XP')
  })

  it('a correct first answer has no reveal note', () => {
    renderAt(`/challenges/${s.id}`)
    fireEvent.click(screen.getByLabelText(right().text))
    fireEvent.click(checkBtn())
    expect(screen.getAllByRole('status')[0]).not.toHaveTextContent('No XP because the answer was shown.')
    expect(loadProgress().challengesDone).toEqual([s.id])
  })

  it('the fifth pass shows the badge line inside a status region', () => {
    seed({ challengesDone: [spots[1].id, spots[2].id, spots[3].id, spots[4].id] })
    renderAt(`/challenges/${s.id}`)
    fireEvent.click(screen.getByLabelText(right().text))
    fireEvent.click(checkBtn())
    expect(screen.getByText(/Badge earned: Challenger/).closest('[role=status]')).not.toBeNull()
  })

  it('a done challenge answered again earns nothing', () => {
    seed({ challengesDone: [s.id], xp: 15 })
    renderAt(`/challenges/${s.id}`)
    fireEvent.click(screen.getByLabelText(right().text))
    fireEvent.click(checkBtn())
    expect(loadProgress().xp).toBe(15)
    expect(screen.getAllByRole('status')[0]).not.toHaveTextContent('+15')
  })

  it('links Back, and Next to the next spot challenge; hides Next on the last', () => {
    const { unmount } = renderAt(`/challenges/${s.id}`)
    expect(screen.getByRole('link', { name: 'Next challenge' })).toHaveAttribute(
      'href',
      `#/challenges/${spots[1].id}`,
    )
    unmount()
    renderAt(`/challenges/${spots[spots.length - 1].id}`)
    expect(screen.queryByRole('link', { name: 'Next challenge' })).not.toBeInTheDocument()
  })

  it('shows criteria when the challenge has them', () => {
    const c = spots.find((x) => x.criteria)
    if (!c) return
    renderAt(`/challenges/${c.id}`)
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === c.criteria)).toBeInTheDocument()
  })
})
