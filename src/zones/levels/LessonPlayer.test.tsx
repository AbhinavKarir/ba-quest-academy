import { StrictMode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLevel, loadLevels, type Level } from '../../content/levels'
import { loadReferences } from '../../content/load'
import { checkStory } from '../../coach/checkStory'
import {
  __resetProgressMemoryForTests,
  defaultProgress,
  loadProgress,
  saveProgress,
  type Progress,
} from '../../progress/store'
import { Shell } from '../../layout/Shell'
import { LessonPlayer } from './LessonPlayer'
import { COACH_PAUSE_MS } from '../practice/pause'
import { LevelPath } from './LevelPath'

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

const levels = loadLevels()
const refs = loadReferences()
const L1 = getLevel('the-card')!
const L5 = getLevel('confirmation')!
const L7 = getLevel('regulated-sprint')!

const PASSING_L1 = 'As a business owner, I want to see my account balance, so that I know if I can pay my supplier.'
const PASSING_L1_B = 'As a bakery owner, I want to see my account balance, so that I know if I can pay my supplier.'
const PASSING_L5 = 'As a credit card holder, I want to confirm that a flagged purchase was mine, so that my card keeps working.'
const GWT = 'Given a purchase looks unusual, When the bank flags it, Then I get an alert'
const PASSING_L1_HINT =
  'As a business owner, I want to see my account balance easily, so that I know if I can pay my supplier.'
const CLEAN_L3 =
  'As a customer, I want to send money to a friend using their email address, so that I can pay them back for concert tickets.'
const NOTE = 'Continue unlocks when your story passes the check.'

/** Levels before `n` completed, with every task and quiz recorded. */
function completedBefore(n: number): Partial<Progress> {
  const done = levels.filter((l) => l.n < n)
  const per: Progress['levels'] = {}
  for (const l of done) per[l.id] = { tasksDone: l.tasks.map((t) => t.id), quizPassed: true }
  return { completedLevels: done.map((l) => l.id), levels: per }
}

function seed(p: Partial<Progress>) {
  saveProgress({ ...defaultProgress(), ...p })
}

function withTasksDone(base: Partial<Progress>, level: Level): Partial<Progress> {
  return {
    ...base,
    levels: { ...base.levels, [level.id]: { tasksDone: level.tasks.map((t) => t.id), quizPassed: false } },
  }
}

function renderAt(path: string, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={[path]}>
      <Shell>
        <Routes>
          <Route path="/levels" element={<LevelPath />} />
          <Route path="/levels/:id" element={<LessonPlayer />} />
        </Routes>
      </Shell>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}

const continueBtn = () => screen.getByRole('button', { name: 'Continue' })
const backBtn = () => screen.getByRole('button', { name: 'Back' })
const checkBtn = () => screen.getByRole('button', { name: 'Check my story' })
const h2 = () => screen.getAllByRole('heading', { level: 2 })[0]
const expectDisabled = (el: HTMLElement) => expect(el).toHaveAttribute('aria-disabled', 'true')
const expectEnabled = (el: HTMLElement) => expect(el).not.toHaveAttribute('aria-disabled')

function stepTo(n: number) {
  for (let i = 1; i < n; i++) fireEvent.click(continueBtn())
}

function answerQuiz(level: Level) {
  for (const q of level.quiz) {
    const text = q.options.find((o) => o.id === q.answer)!.text
    fireEvent.click(screen.getByLabelText(text))
  }
  fireEvent.click(screen.getByRole('button', { name: 'Check answers' }))
}

function settle() {
  act(() => {
    vi.advanceTimersByTime(COACH_PAUSE_MS)
  })
}

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  play.mockClear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('LessonPlayer: layout and steps', () => {
  it('opens Level 1 on the lesson with the title, scenario note, progress bar and sources', () => {
    renderAt('/levels/the-card')
    expect(screen.getByRole('heading', { level: 1, name: 'Level 1: The Card' })).toBeInTheDocument()
    expect(screen.getByText(`Fictional sample scenario: ${L1.scenario}.`)).toBeInTheDocument()
    const bar = screen.getByRole('progressbar', { name: 'Lesson progress' })
    expect(bar).toHaveAttribute('aria-valuemin', '1')
    expect(bar).toHaveAttribute('aria-valuemax', '5')
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(screen.getByText('Step 1 of 5')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Exit' })).toHaveAttribute('href', '#/levels')
    expect(h2()).toHaveTextContent('Lesson')
    expect(screen.getByText(L1.lesson[0])).toBeInTheDocument()
    const ref = refs.find((r) => r.id === L1.lessonSources![0])!
    const link = screen.getByRole('link', {
      name: `Lucassen et al., 2016. Source: ${ref.apa} (opens in a new tab)`,
    })
    expect(link).toHaveAttribute('href', ref.url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveTextContent('Lucassen et al., 2016')
    expectDisabled(backBtn())
    expect(document.activeElement).toBe(document.body)
  })

  it('under StrictMode the first render does not move focus to the step heading', () => {
    renderAt('/levels/the-card', true)
    expect(h2()).toHaveTextContent('Lesson')
    expect(document.activeElement).toBe(document.body)
    fireEvent.click(continueBtn())
    expect(document.activeElement).toBe(h2())
  })

  it('walks a 1-task level in order: lesson, examples, task, research, quiz', () => {
    seed(withTasksDone({}, L1))
    renderAt('/levels/the-card')
    const names = ['Lesson', 'Good and bad examples', 'Your task 1 of 1', 'Research says', 'Quiz']
    names.forEach((name, i) => {
      expect(h2()).toHaveTextContent(name)
      expect(screen.getByText(`Step ${i + 1} of 5`)).toBeInTheDocument()
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(i + 1))
      if (i > 0) expect(document.activeElement).toBe(h2())
      if (i < names.length - 1) fireEvent.click(continueBtn())
    })
  })

  it('walks a 3-task level: three task steps, seven steps in all', () => {
    seed(withTasksDone(completedBefore(5), L5))
    renderAt('/levels/confirmation')
    const names = [
      'Lesson',
      'Good and bad examples',
      'Your task 1 of 3',
      'Your task 2 of 3',
      'Your task 3 of 3',
      'Research says',
      'Quiz',
    ]
    names.forEach((name, i) => {
      expect(h2()).toHaveTextContent(name)
      expect(screen.getByText(`Step ${i + 1} of 7`)).toBeInTheDocument()
      if (i < names.length - 1) fireEvent.click(continueBtn())
    })
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '7')
  })

  it('shows labelled good and bad examples with their why lines', () => {
    renderAt('/levels/the-card')
    stepTo(2)
    expect(screen.getByText('Works')).toBeInTheDocument()
    expect(screen.getByText('Needs work')).toBeInTheDocument()
    expect(screen.getByText(L1.examples.good.story)).toBeInTheDocument()
    expect(screen.getByText(L1.examples.good.why)).toBeInTheDocument()
    expect(screen.getByText(L1.examples.bad.story)).toBeInTheDocument()
    expect(screen.getByText(L1.examples.bad.why)).toBeInTheDocument()
  })

  it('shows criteria under an example that has them', () => {
    seed(completedBefore(7))
    renderAt('/levels/regulated-sprint')
    stepTo(2)
    const crit = L7.examples.good.criteria!
    expect(screen.getByText((_, el) => el?.textContent === crit && el.tagName === 'P')).toBeInTheDocument()
  })

  it('shows the research card with a source link', () => {
    seed(withTasksDone({}, L1))
    renderAt('/levels/the-card')
    stepTo(4)
    expect(h2()).toHaveTextContent('Research says')
    expect(screen.getByText(L1.research.text)).toBeInTheDocument()
    const ref = refs.find((r) => r.id === L1.research.sourceId)!
    const link = screen.getByRole('link', { name: `Source: ${ref.apa} (opens in a new tab)` })
    expect(link).toHaveTextContent('Source')
    expect(link).toHaveAttribute('href', ref.url)
  })

  it('Back returns to the previous step and moves focus to its heading', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.click(backBtn())
    expect(h2()).toHaveTextContent('Good and bad examples')
    expect(document.activeElement).toBe(h2())
  })
})

describe('LessonPlayer: task steps', () => {
  it('in a lesson the coach heading stays an h3 under the step h2', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    expect(screen.getByTestId('coach-summary').tagName).toBe('H3')
  })

  it('keeps Continue disabled on an unpassed task, with the reason and the coach scope line', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    expect(h2()).toHaveTextContent('Your task 1 of 1')
    expect(screen.getByText(L1.tasks[0].prompt)).toBeInTheDocument()
    expect(screen.getByLabelText('Your story')).toHaveValue(L1.tasks[0].starter)
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: 1 to fix, 0 worth a look')
    expect(screen.getByText('Fix this to continue')).toBeInTheDocument()
    expect(screen.queryByText('Fix this before saving')).toBeNull()
    expect(screen.getByText('The coach checks structure, not business value.')).toBeInTheDocument()
    const btn = continueBtn()
    expectDisabled(btn)
    const noteId = btn.getAttribute('aria-describedby')!
    expect(document.getElementById(noteId)).toHaveTextContent(NOTE)
    fireEvent.click(btn)
    expect(h2()).toHaveTextContent('Your task 1 of 1')
  })

  it('a passing story passes only on Check my story, awards +20 once; a reload keeps the pass with no second award', () => {
    vi.useFakeTimers()
    const first = renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1 } })
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    // the live coach updates, but nothing is recorded until the learner checks.
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: structure passed')
    expectDisabled(continueBtn())
    expect(loadProgress().xp).toBe(0)
    expect(play).not.toHaveBeenCalled()

    fireEvent.click(checkBtn())
    expect(screen.getByText('+20')).toBeInTheDocument()
    expect(screen.getByText('The structure is right. Read it once more: is it what this person needs?')).toBeInTheDocument()
    expectEnabled(continueBtn())
    expect(continueBtn()).not.toHaveAttribute('aria-describedby')
    expect(loadProgress().xp).toBe(20)
    expect(loadProgress().levels['the-card'].tasksDone).toEqual(['write-balance-story'])
    expect(play).toHaveBeenCalledWith('correct')
    expect(play).toHaveBeenCalledTimes(1)

    // Edit to another passing story and check again: no second award.
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1_B } })
    fireEvent.click(checkBtn())
    expect(loadProgress().xp).toBe(20)
    expect(play).toHaveBeenCalledTimes(2)

    first.unmount()
    renderAt('/levels/the-card')
    expect(h2()).toHaveTextContent('Lesson')
    stepTo(3)
    expect(screen.getByText('Done earlier.')).toBeInTheDocument()
    expect(screen.queryByText('+20')).toBeNull()
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: edit your story to check it again')
    expect(screen.getByTestId('findings')).toBeEmptyDOMElement()
    expectEnabled(continueBtn())
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1 } })
    settle()
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: structure passed')
    expect(loadProgress().xp).toBe(20)
    expect(play).toHaveBeenCalledTimes(2)
  })

  it('compact coach cards in a task offer a More disclosure', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    const more = within(screen.getByTestId('findings')).getByRole('button', { name: 'More' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(within(screen.getByTestId('findings')).getByText('Why it matters')).toBeInTheDocument()
  })

  it('Check my story is a primary button below the story box', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    const btn = checkBtn()
    expect(btn.className).toMatch(/primary/)
    const box = screen.getByLabelText('Your story')
    expect(box.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('a failed check awards nothing and moves focus to the story box, which the coach summary describes (B12)', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.click(checkBtn())
    const summary = screen.getByTestId('coach-summary')
    expect(summary).toHaveTextContent('Coach: 1 to fix, 0 worth a look')
    const box = screen.getByLabelText('Your story')
    expect(document.activeElement).toBe(box)
    expect(box).toHaveAccessibleDescription('Coach: 1 to fix, 0 worth a look')
    expect(box).toHaveAttribute('aria-invalid', 'true')
    expect(loadProgress().xp).toBe(0)
    expect(screen.queryByText('Task passed.')).toBeNull()
    expectDisabled(continueBtn())
    expect(play).toHaveBeenCalledExactlyOnceWith('try-again')
  })

  it('when hints remain, the success line says nothing blocks and points at the hints', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1_HINT } })
    fireEvent.click(checkBtn())
    expect(screen.getByText('+20')).toBeInTheDocument()
    expect(screen.getByText('Nothing left that blocks you. The hints below are still worth a look.')).toBeInTheDocument()
    expect(screen.queryByText('The structure is right. Read it once more: is it what this person needs?')).toBeNull()
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: 0 to fix, 1 worth a look')
  })

  it('a mid-sentence "so that I" is blocked on Check: a stub reason counts as missing', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    const story = 'As a business owner, I want to see my account balance, so that I'
    expect(checkStory(story, { template: 'connextra-with-ends' }).map((f) => f.ruleId)).toContain('so-that')
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: story } })
    fireEvent.click(checkBtn())
    expect(loadProgress().xp).toBe(0)
    expectDisabled(continueBtn())
    expect(document.activeElement).toBe(screen.getByLabelText('Your story')) // B12: the box to fix
  })

  it('editing after a pass clears "Task passed"; a done task that no longer passes says "Task done."', () => {
    vi.useFakeTimers()
    renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1 } })
    fireEvent.click(checkBtn())
    expect(screen.getByText('Task passed.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: 'As a business owner' } })
    settle()
    expect(screen.queryByText('Task passed.')).toBeNull()
    expect(screen.queryByText('The structure is right. Read it once more: is it what this person needs?')).toBeNull()
    expect(screen.getByText('Task done.')).toBeInTheDocument()
    expectEnabled(continueBtn())
    // Back to a passing story: no claim either way until checked; no "Task done." needed while it passes.
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1_B } })
    settle()
    expect(screen.queryByText('Task done.')).toBeNull()
  })

  it('a task done on an earlier visit that no longer passes says "Task done."', () => {
    vi.useFakeTimers()
    seed(withTasksDone({}, L1))
    renderAt('/levels/the-card')
    stepTo(3)
    expect(screen.getByText('Done earlier.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: 'As a baker' } })
    settle()
    expect(screen.getByText('Task done.')).toBeInTheDocument()
    expect(screen.queryByText('Done earlier.')).toBeNull()
  })

  it('after an edit on a done task the coach checks normally, even back at the starter', () => {
    vi.useFakeTimers()
    seed(withTasksDone({}, L1))
    renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: 'As a baker' } })
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: L1.tasks[0].starter } })
    settle()
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: 1 to fix, 0 worth a look')
  })

  it("Level 3: the starter is blocked by the task's own skill checks, even the hints; a clean rewrite passes", () => {
    seed(completedBefore(3))
    renderAt('/levels/clean-stories')
    stepTo(3)
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: 4 to fix, 0 worth a look')
    // minimal is a likely rule (its own label); atomic, problem-oriented and unambiguous are gated hints.
    expect(screen.getAllByText('Fix this to continue')).toHaveLength(3)
    expect(screen.getAllByText('Likely issue')).toHaveLength(1)
    expect(screen.queryByText('Worth a look')).toBeNull()
    fireEvent.click(checkBtn())
    expect(loadProgress().xp).toBe(0)
    expect(document.activeElement).toBe(screen.getByLabelText('Your story')) // B12: the box to fix
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: CLEAN_L3 } })
    fireEvent.click(checkBtn())
    expect(screen.getByText('+20')).toBeInTheDocument()
    expect(loadProgress().levels['clean-stories'].tasksDone).toEqual(['clean-payment-story'])
  })

  it('Level 4: too-big counts as "to fix" for this task while other hints stay hints', () => {
    seed(completedBefore(4))
    renderAt('/levels/invest-gate')
    stepTo(3)
    // starter: so-that (firm), atomic (hint), too-big (hint, but gated here)
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: 2 to fix, 1 worth a look')
    expect(screen.getAllByText('Fix this to continue')).toHaveLength(2)
    expect(screen.getAllByText('Worth a look')).toHaveLength(1)
  })

  it('a story+criteria task needs criteria with at least one well-formed Given/When/Then', () => {
    seed(completedBefore(5))
    renderAt('/levels/confirmation')
    stepTo(3)
    expect(screen.getByLabelText('Acceptance criteria')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L5 } })
    fireEvent.click(checkBtn())
    expectDisabled(continueBtn())
    expect(screen.getByText('This task needs acceptance criteria.')).toBeInTheDocument()
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: 1 to fix, 0 worth a look')
    expect(loadProgress().xp).toBe(0)

    // A lone "G" is not a criterion yet: the structure finding blocks.
    fireEvent.change(screen.getByLabelText('Acceptance criteria'), { target: { value: 'G' } })
    fireEvent.click(checkBtn())
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: 1 to fix, 0 worth a look')
    expect(screen.getByText('Fix this to continue')).toBeInTheDocument()
    expect(loadProgress().xp).toBe(0)

    fireEvent.change(screen.getByLabelText('Acceptance criteria'), { target: { value: GWT } })
    fireEvent.click(checkBtn())
    expectEnabled(continueBtn())
    expect(loadProgress().levels.confirmation.tasksDone).toEqual(['alert-sent'])
    expect(loadProgress().xp).toBe(20)
  })

  it('the raw toolkit story and Given/When/Then patterns do not pass on Check', () => {
    seed(completedBefore(5))
    renderAt('/levels/confirmation')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), {
      target: { value: 'As a <role>, I want to <action>, so that <benefit>.' },
    })
    fireEvent.change(screen.getByLabelText('Acceptance criteria'), {
      target: { value: 'Given <the starting situation>, When <the event>, Then <one result you can check>.' },
    })
    fireEvent.click(checkBtn())
    expectDisabled(continueBtn())
    // One firm placeholder card for the story and one for the criteria.
    expect(screen.getByTestId('coach-summary')).toHaveTextContent('Coach: 2 to fix, 0 worth a look')
    expect(screen.getAllByText('Filled in')).toHaveLength(2)
    expect(screen.getAllByText('Fix this to continue')).toHaveLength(2)
    // The visible card line names the gap (parked item 7).
    expect(screen.getByText(/^Replace <role> with your own words/)).toBeInTheDocument()
    expect(screen.getByText(/^Replace <the starting situation> with your own words/)).toBeInTheDocument()
    expect(loadProgress().levels.confirmation?.tasksDone ?? []).toEqual([])
    expect(loadProgress().xp).toBe(0)
  })

  it('with one well-formed criterion, a second malformed one stays a hint', () => {
    seed(completedBefore(5))
    renderAt('/levels/confirmation')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L5 } })
    fireEvent.change(screen.getByLabelText('Acceptance criteria'), { target: { value: `${GWT}\n\nG` } })
    fireEvent.click(checkBtn())
    expect(screen.getByText('+20')).toBeInTheDocument()
    expect(screen.getByText('Worth a look')).toBeInTheDocument()
  })

  it('a passing draft restored by Back is recorded only when checked', () => {
    vi.useFakeTimers()
    renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1 } })
    fireEvent.click(backBtn())
    fireEvent.click(continueBtn())
    settle()
    expect(loadProgress().xp).toBe(0)
    expectDisabled(continueBtn())
    fireEvent.click(checkBtn())
    expect(loadProgress().xp).toBe(20)
    expect(screen.getByText('+20')).toBeInTheDocument()
    expectEnabled(continueBtn())
  })

  it('keeps a draft when the learner goes back and returns', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: 'As a baker, I want' } })
    fireEvent.click(backBtn())
    fireEvent.click(continueBtn())
    expect(screen.getByLabelText('Your story')).toHaveValue('As a baker, I want')
  })
})

describe('LessonPlayer: task audit fixes', () => {
  const liveTexts = () =>
    [...document.querySelectorAll('[role="status"], [aria-live]')]
      .map((el) => el.textContent ?? '')
      .filter((t) => t !== '')

  it('one announcement per Check: a fail fills no live region, a pass fills one (B8)', () => {
    renderAt('/levels/the-card')
    stepTo(3)
    expect(screen.getByTestId('coach-summary')).not.toHaveAttribute('aria-live')
    fireEvent.click(checkBtn())
    expect(liveTexts()).toEqual([])
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1 } })
    fireEvent.click(checkBtn())
    expect(liveTexts()).toEqual(['+20Task passed.The structure is right. Read it once more: is it what this person needs?'])
  })

  it('aria-invalid comes only from a Check, and an edit clears it (B13)', () => {
    vi.useFakeTimers()
    renderAt('/levels/the-card')
    stepTo(3)
    const box = screen.getByLabelText('Your story')
    settle()
    expect(box).not.toHaveAttribute('aria-invalid')
    fireEvent.click(checkBtn())
    expect(box).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(box, { target: { value: 'As a' } })
    settle()
    expect(box).not.toHaveAttribute('aria-invalid')
  })

  it('a story+criteria task with a sound story moves focus to the criteria box (B12)', () => {
    seed(completedBefore(5))
    renderAt('/levels/confirmation')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L5 } })
    fireEvent.click(checkBtn())
    const crit = screen.getByLabelText('Acceptance criteria')
    expect(document.activeElement).toBe(crit)
    expect(crit).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Your story')).not.toHaveAttribute('aria-invalid')
    expect(crit.getAttribute('aria-describedby')?.split(' ')).toContain(screen.getByTestId('coach-summary').id)
  })

  it('story and criteria boxes have names and no autocomplete (L1)', () => {
    seed(completedBefore(5))
    renderAt('/levels/confirmation')
    stepTo(3)
    expect(screen.getByLabelText('Your story')).toHaveAttribute('name', 'story')
    expect(screen.getByLabelText('Your story')).toHaveAttribute('autocomplete', 'off')
    expect(screen.getByLabelText('Acceptance criteria')).toHaveAttribute('name', 'criteria')
    expect(screen.getByLabelText('Acceptance criteria')).toHaveAttribute('autocomplete', 'off')
  })

  it('the quiz result status is in place, empty, before the quiz is passed (B14)', () => {
    seed({ ...completedBefore(2), xp: 50 })
    renderAt('/levels/the-card')
    stepTo(5)
    const region = screen.getByTestId('quiz-done')
    expect(region).toHaveAttribute('role', 'status')
    expect(region).toBeEmptyDOMElement()
    answerQuiz(L1)
    expect(screen.getByTestId('quiz-done')).toHaveTextContent('Quiz passed.')
  })
})

describe('LessonPlayer: drafts', () => {
  it('keeps a task draft after leaving the lesson and coming back', () => {
    const first = renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: 'As a baker, I want' } })
    first.unmount()
    renderAt('/levels/the-card')
    stepTo(3)
    expect(screen.getByLabelText('Your story')).toHaveValue('As a baker, I want')
  })

  it('a pass clears the draft, so the next visit starts from the starter', () => {
    const first = renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1 } })
    fireEvent.click(checkBtn())
    first.unmount()
    expect(loadProgress().drafts).toEqual({})
    renderAt('/levels/the-card')
    stepTo(3)
    expect(screen.getByLabelText('Your story')).toHaveValue(L1.tasks[0].starter)
  })
})

describe('LessonPlayer: stale drafts (round 1)', () => {
  it('opening a lesson drops task drafts for levels or tasks that no longer exist', () => {
    const d = { story: 'old', criteria: '' }
    seed({ drafts: { 'task:gone:t1': d, 'task:the-card:gone': d, 'task:the-card:write-balance-story': d, lab: d } })
    renderAt('/levels/the-card')
    expect(Object.keys(loadProgress().drafts).sort()).toEqual(['lab', 'task:the-card:write-balance-story'])
  })
})

describe('LessonPlayer: drafts after a pass (round 1)', () => {
  it('a passed task stays cleared while the learner types in the next task', () => {
    seed(completedBefore(5))
    const first = renderAt('/levels/confirmation')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L5 } })
    fireEvent.change(screen.getByLabelText('Acceptance criteria'), { target: { value: GWT } })
    fireEvent.click(checkBtn())
    expect(loadProgress().levels.confirmation.tasksDone).toEqual(['alert-sent'])
    fireEvent.click(continueBtn())
    expect(h2()).toHaveTextContent('Your task 2 of 3')
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: 'As a card holder, I want' } })
    first.unmount()
    expect(Object.keys(loadProgress().drafts)).toEqual(['task:confirmation:confirm-it-was-me'])
  })
})

describe('LessonPlayer: quiz and completion', () => {
  it('Continue on the quiz waits for a pass; passing completes the level and opens the unlock dialog', () => {
    vi.useFakeTimers()
    seed(withTasksDone({}, L1))
    renderAt('/levels/the-card')
    stepTo(5)
    expect(h2()).toHaveTextContent('Quiz')
    expectDisabled(continueBtn())
    answerQuiz(L1)
    expect(loadProgress().completedLevels).toEqual(['the-card'])
    expect(loadProgress().xp).toBe(30)
    expect(screen.getByText('+30')).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('correct')
    expect(play).not.toHaveBeenCalledWith('unlock')
    expect(screen.getByText('Level complete. Continue to see what you unlocked.')).toHaveAttribute('role', 'status')
    fireEvent.click(continueBtn())
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Level 2 unlocked' })).toBeInTheDocument()
    expect(within(dialog).getByText('You finished The Card with 50 XP. Next up: The Why.')).toBeInTheDocument()
    expect(within(dialog).getByText(`Badge earned: ${L1.badge.name}`)).toBeInTheDocument()
    // The unlock sound now, the badge sound a moment later, not on top of each other.
    expect(play).toHaveBeenCalledWith('unlock')
    expect(play).not.toHaveBeenCalledWith('badge')
    act(() => {
      vi.advanceTimersByTime(COACH_PAUSE_MS + 100)
    })
    expect(play).toHaveBeenCalledWith('badge')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start Level 2' }))
    const title = screen.getByRole('heading', { level: 1, name: 'Level 2: The Why' })
    expect(document.activeElement).toBe(title)
    expect(screen.getByText('Step 1 of 5')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closing the unlock dialog goes back to the level path', () => {
    seed(withTasksDone({}, L1))
    renderAt('/levels/the-card')
    stepTo(5)
    answerQuiz(L1)
    fireEvent.click(continueBtn())
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back to levels' }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Your quest' }))
  })

  it('with the quiz passed earlier, passing the last task completes the level from the task step', () => {
    vi.useFakeTimers()
    seed({ levels: { 'the-card': { tasksDone: [], quizPassed: true } }, xp: 30 })
    renderAt('/levels/the-card')
    stepTo(3)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: PASSING_L1 } })
    fireEvent.click(checkBtn())
    expect(loadProgress().completedLevels).toEqual(['the-card'])
    expect(screen.getByText('Level complete. Continue to see what you unlocked.')).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('correct')
    expect(play).not.toHaveBeenCalledWith('unlock')
    fireEvent.click(continueBtn())
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Level 2 unlocked' })).toBeInTheDocument()
    expect(play).toHaveBeenCalledWith('unlock')
    settle()
    settle()
    expect(play).toHaveBeenCalledWith('badge')
  })

  it('leaving before the badge sound plays cancels it', () => {
    vi.useFakeTimers()
    seed(withTasksDone({}, L1))
    const view = renderAt('/levels/the-card')
    stepTo(5)
    answerQuiz(L1)
    fireEvent.click(continueBtn())
    expect(play).toHaveBeenCalledWith('unlock')
    view.unmount()
    act(() => {
      vi.advanceTimersByTime(COACH_PAUSE_MS + 100)
    })
    expect(play).not.toHaveBeenCalledWith('badge')
  })

  it('finishing Level 7 shows the completion panel instead of a dialog', () => {
    vi.useFakeTimers()
    seed(withTasksDone(completedBefore(7), L7))
    renderAt('/levels/regulated-sprint')
    stepTo(5)
    answerQuiz(L7)
    fireEvent.click(continueBtn())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'You finished all seven levels.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Try expert mode' })).toHaveAttribute('href', '#/levels/expert')
    expect(screen.getByRole('link', { name: 'Back to your quest' })).toHaveAttribute('href', '#/levels')
    expect(play).toHaveBeenCalledWith('unlock')
    act(() => {
      vi.advanceTimersByTime(COACH_PAUSE_MS + 100)
    })
    expect(play).toHaveBeenCalledWith('badge')
  })

  it('replaying a finished level: the quiz pass says so and offers the way back, with no award or dialog', () => {
    seed({ ...completedBefore(2), xp: 50 })
    renderAt('/levels/the-card')
    stepTo(5)
    expectEnabled(continueBtn())
    answerQuiz(L1)
    expect(screen.getByText('Quiz passed.')).toBeInTheDocument()
    expect(screen.queryByText('+30')).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to your quest' })).toHaveAttribute('href', '#/levels')
    fireEvent.click(continueBtn())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Your quest' })).toBeInTheDocument()
    expect(loadProgress().xp).toBe(50)
    expect(play).toHaveBeenCalledExactlyOnceWith('correct')
  })
})

describe('LessonPlayer: locked and unknown levels', () => {
  it('a deep link to a locked level names what to finish and links to the next open level', () => {
    renderAt('/levels/the-why')
    expect(screen.getByRole('heading', { level: 1, name: 'Level 2: The Why is locked.' })).toBeInTheDocument()
    expect(screen.getByText('Finish Level 1: The Card first.')).toBeInTheDocument()
    expect(screen.queryByText(/Your next open level/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Go to Level 1' })).toHaveAttribute('href', '#/levels/the-card')
    expect(screen.queryByRole('heading', { name: 'Lesson' })).toBeNull()
    expect(screen.queryByText(getLevel('the-why')!.lesson[0])).toBeNull()
  })

  it('points to the next open level, not always Level 1', () => {
    seed(completedBefore(3))
    renderAt('/levels/confirmation')
    expect(screen.getByRole('heading', { level: 1, name: 'Level 5: Confirmation is locked.' })).toBeInTheDocument()
    expect(screen.getByText('Finish Level 4: INVEST Gate first.')).toBeInTheDocument()
    const nextLine = screen.getByText('Your next open level is Level 3.')
    const link = screen.getByRole('link', { name: 'Go to Level 3' })
    expect(nextLine.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Go to Level 3' })).toHaveAttribute('href', '#/levels/clean-stories')
  })

  it('an unknown id shows the not-found page', () => {
    renderAt('/levels/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByText("That page doesn’t exist.")).toBeInTheDocument()
  })
})
