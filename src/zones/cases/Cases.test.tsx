import { StrictMode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadReferences } from '../../content/load'
import { loadCases } from '../../content/cases'
import {
  __resetProgressMemoryForTests,
  defaultProgress,
  loadProgress,
  saveProgress,
  type Progress,
} from '../../progress/store'
import { sourceLabel } from '../levels/sourceLabel'
import { CaseList } from './CaseList'
import { CaseStudy } from './CaseStudy'
import { COACH_PAUSE_MS } from '../practice/pause'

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

const cases = loadCases()
const open = cases.find((c) => c.id === 'open-banking-consent')!
const access = cases.find((c) => c.id === 'accessible-online-banking')!

function renderAt(path: string, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/cases" element={<CaseList />} />
        <Route path="/cases/:id" element={<CaseStudy />} />
      </Routes>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}
function seed(p: Partial<Progress>) {
  saveProgress({ ...defaultProgress(), ...p })
}
function editor(i: number) {
  return screen.getByRole('region', { name: `Story ${i}` })
}
function fill(i: number, story: string, criteria: string) {
  const r = editor(i)
  fireEvent.change(within(r).getByRole('textbox', { name: /Your story/ }), { target: { value: story } })
  fireEvent.change(within(r).getByRole('textbox', { name: /Acceptance criteria/ }), { target: { value: criteria } })
}
function fillModel(c: typeof open, upTo = c.model.length) {
  c.model.slice(0, upTo).forEach((m, i) => fill(i + 1, m.story, m.criteria))
}
const check = () => fireEvent.click(screen.getByRole('button', { name: 'Check my stories' }))

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  play.mockClear()
})
afterEach(() => vi.useRealTimers())

describe('CaseList', () => {
  it('has the h1, the lede and one link per case, with "Done" text only when done', () => {
    seed({ casesDone: [access.id] })
    renderAt('/cases')
    const h1 = screen.getByRole('heading', { level: 1, name: 'Case studies' })
    expect(h1).toHaveAttribute('tabindex', '-1')
    expect(
      screen.getByText('Realistic briefs with competing stakeholders. Write the stories, then compare with a model answer.'),
    ).toBeInTheDocument()
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(2)
    const a = screen.getByRole('link', { name: new RegExp(access.title) })
    expect(a).toHaveAttribute('href', `#/cases/${access.id}`)
    expect(a).toHaveTextContent('Done')
    expect(a).toHaveTextContent(access.scenario)
    expect(screen.getByRole('link', { name: new RegExp(open.title) })).not.toHaveTextContent('Done')
  })
})

describe('CaseStudy page', () => {
  it('shows the brief, the fictional stakeholders and the editors, and no model answer yet', () => {
    renderAt(`/cases/${open.id}`)
    const h1 = screen.getByRole('heading', { level: 1, name: open.title })
    expect(h1).toHaveAttribute('tabindex', '-1')
    expect(screen.getByText(`Fictional sample scenario: ${open.scenario}.`)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Brief' })).toBeInTheDocument()
    for (const p of open.brief) expect(screen.getByText(p)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Stakeholders' })).toBeInTheDocument()
    expect(screen.getByText('Fictional stakeholders.')).toBeInTheDocument()
    for (const s of open.stakeholders) {
      expect(screen.getByText(s.quote)).toBeInTheDocument()
      expect(screen.getByText(s.name)).toBeInTheDocument()
    }
    expect(screen.getByRole('heading', { level: 2, name: 'Your task' })).toBeInTheDocument()
    expect(screen.getByText(open.task.prompt)).toBeInTheDocument()
    for (let i = 1; i <= open.task.count; i++) {
      expect(within(editor(i)).getByRole('heading', { level: 3, name: `Story ${i}` })).toBeInTheDocument()
      expect(within(editor(i)).getByRole('textbox', { name: /Your story/ })).toHaveValue('')
      expect(within(editor(i)).getByRole('textbox', { name: /Acceptance criteria/ })).toHaveValue('')
    }
    expect(screen.getByRole('button', { name: 'Check my stories' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Model answer' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Sources' })).toBeInTheDocument()
  })

  it('shows the live coach on each editor after typing', () => {
    vi.useFakeTimers()
    renderAt(`/cases/${open.id}`)
    fill(1, 'I want to see my balance', '')
    act(() => {
      vi.advanceTimersByTime(COACH_PAUSE_MS + 100)
    })
    expect(within(editor(1)).getByTestId('coach-summary').textContent).toMatch(/to fix/)
    expect(within(editor(2)).getByTestId('coach-summary')).toHaveTextContent('Coach: waiting for your story')
  })

  it('shows not found for an unknown id', () => {
    renderAt('/cases/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })

  it('keeps the status region rendered, and empty, before any check', () => {
    renderAt(`/cases/${open.id}`)
    const status = screen.getByTestId('case-status')
    expect(status).toHaveAttribute('role', 'status')
    expect(status).toBeEmptyDOMElement()
  })
})

describe('Check my stories', () => {
  it('names the stories that need work, focuses the first box to fix, and awards nothing (B12)', () => {
    renderAt(`/cases/${open.id}`)
    fillModel(open, 2)
    check()
    const status = screen.getByTestId('case-status')
    expect(status).toHaveTextContent('Story 3 needs work.')
    expect(within(editor(3)).getByRole('textbox', { name: /Your story/ })).toHaveFocus()
    expect(loadProgress().xp).toBe(0)
    expect(screen.queryByRole('heading', { name: 'Model answer' })).toBeNull()
    expect(play).toHaveBeenCalledExactlyOnceWith('try-again')
  })

  it('names several stories', () => {
    renderAt(`/cases/${open.id}`)
    check()
    expect(screen.getByTestId('case-status')).toHaveTextContent('Stories 1, 2 and 3 need work.')
  })

  it('fails a story with no well-formed criterion', () => {
    renderAt(`/cases/${open.id}`)
    fillModel(open)
    fill(2, open.model[1].story, 'It should work well.')
    check()
    expect(screen.getByTestId('case-status')).toHaveTextContent('Story 2 needs work.')
    expect(loadProgress().xp).toBe(0)
  })

  it('fails when a story repeats an earlier one, even if each passes the coach', () => {
    renderAt(`/cases/${open.id}`)
    fillModel(open)
    fill(3, `  ${open.model[0].story.toUpperCase()}  `.replace(/\.$/, ''), open.model[2].criteria)
    check()
    const status = screen.getByTestId('case-status')
    expect(status).toHaveTextContent('Story 3 repeats story 1.')
    expect(status).not.toHaveTextContent('need')
    expect(within(editor(3)).getByRole('textbox', { name: /Your story/ })).toHaveFocus()
    expect(loadProgress().xp).toBe(0)
    expect(screen.queryByRole('heading', { name: 'Model answer' })).toBeNull()
  })

  it('names stories that need work and a repeat together', () => {
    renderAt(`/cases/${open.id}`)
    fillModel(open)
    fill(2, open.model[1].story, 'It should work well.')
    fill(3, open.model[0].story, open.model[2].criteria)
    check()
    expect(screen.getByTestId('case-status')).toHaveTextContent('Story 2 needs work. Story 3 repeats story 1.')
    expect(loadProgress().xp).toBe(0)
  })

  it('fails a story with empty criteria even when the story is good', () => {
    renderAt(`/cases/${access.id}`)
    fillModel(access)
    fill(1, access.model[0].story, '')
    check()
    expect(screen.getByTestId('case-status')).toHaveTextContent('Story 1 needs work.')
  })

  it.each([open, access])('passes when every editor passes: +40 once, correct sound, model answer ($id)', (c) => {
    renderAt(`/cases/${c.id}`)
    fillModel(c)
    check()
    expect(screen.getByTestId('case-status')).toHaveTextContent('+40')
    expect(loadProgress().xp).toBe(40)
    expect(loadProgress().casesDone).toEqual([c.id])
    expect(play).toHaveBeenCalledWith('correct')
    expect(screen.getByRole('heading', { level: 2, name: 'Model answer' })).toBeInTheDocument()
    check()
    expect(loadProgress().xp).toBe(40)
  })

  it('pays +40 once under StrictMode', () => {
    renderAt(`/cases/${open.id}`, true)
    fillModel(open)
    check()
    check()
    expect(loadProgress().xp).toBe(40)
  })

  it('earns the badge with a 600ms timer and says so', () => {
    vi.useFakeTimers()
    renderAt(`/cases/${open.id}`)
    fillModel(open)
    check()
    expect(screen.getByText(/Badge earned: Case closed/)).toBeInTheDocument()
    expect(play).not.toHaveBeenCalledWith('badge')
    act(() => {
      vi.advanceTimersByTime(COACH_PAUSE_MS + 100)
    })
    expect(play).toHaveBeenCalledWith('badge')
  })

  it('earns nothing on a case done earlier', () => {
    seed({ casesDone: [open.id], xp: 40, badges: ['badge-case-study'] })
    renderAt(`/cases/${open.id}`)
    fillModel(open)
    check()
    expect(loadProgress().xp).toBe(40)
    expect(screen.getByTestId('case-status')).toHaveTextContent('XP only counts the first time')
    expect(screen.getByRole('heading', { level: 2, name: 'Model answer' })).toBeInTheDocument()
  })
})

describe('Check my stories: announcements and fields (B8, B12, B13)', () => {
  const story = (i: number) => within(editor(i)).getByRole('textbox', { name: /Your story/ })
  const crit = (i: number) => within(editor(i)).getByRole('textbox', { name: /Acceptance criteria/ })
  const liveTexts = () =>
    [...document.querySelectorAll('[role="status"], [aria-live]')]
      .map((el) => el.textContent ?? '')
      .filter((t) => t !== '')

  it('one announcement per Check: only the case status has text, the coach lines are not live', () => {
    renderAt(`/cases/${open.id}`)
    check()
    expect(liveTexts()).toEqual(['Stories 1, 2 and 3 need work.'])
    for (const s of screen.getAllByTestId('coach-summary')) expect(s).not.toHaveAttribute('aria-live')
  })

  it('a good story with bad criteria moves focus to that criteria box', () => {
    renderAt(`/cases/${open.id}`)
    fillModel(open)
    fill(2, open.model[1].story, 'It should work well.')
    check()
    expect(crit(2)).toHaveFocus()
    expect(crit(2)).toHaveAttribute('aria-invalid', 'true')
    expect(story(2)).not.toHaveAttribute('aria-invalid')
  })

  it('each box is described by its own coach summary; aria-invalid only after Check, cleared by an edit', () => {
    vi.useFakeTimers()
    renderAt(`/cases/${open.id}`)
    fill(1, 'As a', '')
    act(() => {
      vi.advanceTimersByTime(COACH_PAUSE_MS + 100)
    })
    const summary = within(editor(1)).getByTestId('coach-summary')
    expect(story(1)).toHaveAccessibleDescription(summary.textContent as string)
    expect(crit(1).getAttribute('aria-describedby')).toBe(summary.id)
    expect(story(1)).not.toHaveAttribute('aria-invalid')
    check()
    expect(story(1)).toHaveAttribute('aria-invalid', 'true')
    expect(crit(1)).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(story(1), { target: { value: 'As a saver' } })
    expect(story(1)).not.toHaveAttribute('aria-invalid')
    expect(crit(1)).toHaveAttribute('aria-invalid', 'true')
  })

  it('boxes have names and no autocomplete (L1)', () => {
    renderAt(`/cases/${open.id}`)
    expect(story(1)).toHaveAttribute('name', 'story-1')
    expect(story(1)).toHaveAttribute('autocomplete', 'off')
    expect(crit(1)).toHaveAttribute('name', 'criteria-1')
    expect(crit(1)).toHaveAttribute('autocomplete', 'off')
  })
})

describe('Case drafts', () => {
  const story = (i: number) => within(editor(i)).getByRole('textbox', { name: /Your story/ })

  it('keeps every story and its criteria after leaving the case and coming back', () => {
    const first = renderAt(`/cases/${open.id}`)
    fill(1, 'As a saver', 'Given')
    fill(3, 'As a parent', '')
    first.unmount()
    renderAt(`/cases/${open.id}`)
    expect(story(1)).toHaveValue('As a saver')
    expect(within(editor(1)).getByRole('textbox', { name: /Acceptance criteria/ })).toHaveValue('Given')
    expect(story(2)).toHaveValue('')
    expect(story(3)).toHaveValue('As a parent')
  })

  it('a pass clears the drafts', () => {
    const first = renderAt(`/cases/${open.id}`)
    fillModel(open)
    check()
    first.unmount()
    expect(loadProgress().drafts).toEqual({})
    renderAt(`/cases/${open.id}`)
    expect(story(1)).toHaveValue('')
  })

  it('after a pass, editing one story saves only that story (round 1)', () => {
    const first = renderAt(`/cases/${open.id}`)
    fillModel(open)
    check()
    fireEvent.change(story(1), { target: { value: 'As a saver, I want' } })
    first.unmount()
    expect(loadProgress().drafts).toEqual({ [`case:${open.id}:1`]: { story: 'As a saver, I want', criteria: open.model[0].criteria } })
  })

  it('opening a case drops drafts for cases or story numbers that no longer exist (round 1)', () => {
    const d = { story: 'old', criteria: '' }
    seed({ drafts: { 'case:gone:1': d, [`case:${open.id}:9`]: d, [`case:${open.id}:2`]: d } })
    renderAt(`/cases/${open.id}`)
    expect(Object.keys(loadProgress().drafts)).toEqual([`case:${open.id}:2`])
  })

  it('drafts are kept per case', () => {
    const first = renderAt(`/cases/${open.id}`)
    fill(1, 'As a saver', '')
    first.unmount()
    renderAt(`/cases/${access.id}`)
    expect(story(1)).toHaveValue('')
  })
})

describe('Model answer', () => {
  function pass(c: typeof open) {
    fillModel(c)
    check()
  }

  it('lists each model story with its criteria and why, plus the Compare note', () => {
    renderAt(`/cases/${access.id}`)
    pass(access)
    const section = screen.getByRole('heading', { level: 2, name: 'Model answer' }).closest('section')!
    expect(within(section).getAllByRole('heading', { level: 3 })).toHaveLength(access.model.length)
    for (const m of access.model) {
      expect(within(section).getByText(m.story)).toBeInTheDocument()
      expect(within(section).getByText(m.why)).toBeInTheDocument()
      for (const block of m.criteria.split(/\n\s*\n/)) {
        expect(within(section).getByText(block.trim())).toBeInTheDocument()
      }
    }
    expect(
      within(section).getByText(
        "Your stories don’t need to match. Check that each one answers a stakeholder concern and that every criterion can be tested.",
      ),
    ).toBeInTheDocument()
    expect(within(section).queryByText(/depends on story 2/)).toBeNull()
  })

  it('adds the dependency note only for open-banking-consent', () => {
    renderAt(`/cases/${open.id}`)
    pass(open)
    expect(screen.getByText('Story 3 depends on story 2, so it would be planned after it.')).toBeInTheDocument()
  })

  it("renders the case's compareNote from content inside the model answer", () => {
    renderAt(`/cases/${open.id}`)
    pass(open)
    const section = screen.getByRole('heading', { level: 2, name: 'Model answer' }).closest('section')!
    expect(within(section).getByText(open.compareNote as string)).toBeInTheDocument()
  })

  it('offers an early reveal that asks first and forfeits the XP', () => {
    renderAt(`/cases/${open.id}`)
    fireEvent.click(screen.getByRole('button', { name: 'Show the model answer (no XP for this case)' }))
    expect(
      screen.getByText('Showing the model answer now means no XP for this case on this visit. Show it?'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Model answer' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Keep trying' }))
    expect(screen.queryByText(/Show it\?/)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Model answer' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Show the model answer (no XP for this case)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show it' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Model answer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Show the model answer/ })).toBeNull()

    fillModel(open)
    check()
    expect(screen.getByTestId('case-status')).toHaveTextContent('Checked. No XP because the model answer was shown.')
    expect(loadProgress().xp).toBe(0)
    expect(loadProgress().casesDone).toEqual([])
    expect(play).toHaveBeenCalledWith('correct')
  })

  it('still reports which stories need work after an early reveal', () => {
    renderAt(`/cases/${open.id}`)
    fireEvent.click(screen.getByRole('button', { name: 'Show the model answer (no XP for this case)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show it' }))
    check()
    expect(screen.getByTestId('case-status')).toHaveTextContent('Stories 1, 2 and 3 need work.')
  })

  it('moves focus through the early-reveal confirmation', () => {
    renderAt(`/cases/${open.id}`)
    const reveal = () => screen.getByRole('button', { name: 'Show the model answer (no XP for this case)' })
    fireEvent.click(reveal())
    const q = screen.getByText('Showing the model answer now means no XP for this case on this visit. Show it?')
    expect(q).toHaveFocus()
    expect(q).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('group', { name: q.textContent! })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Keep trying' }))
    expect(reveal()).toHaveFocus()
    fireEvent.click(reveal())
    fireEvent.click(screen.getByRole('button', { name: 'Show it' }))
    const h = screen.getByRole('heading', { level: 2, name: 'Model answer' })
    expect(h).toHaveFocus()
    expect(h).toHaveAttribute('tabindex', '-1')
  })

  it('focuses the Model answer heading after the instant reveal on a done case', () => {
    seed({ casesDone: [open.id], xp: 40 })
    renderAt(`/cases/${open.id}`)
    fireEvent.click(screen.getByRole('button', { name: 'Show the model answer' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Model answer' })).toHaveFocus()
  })

  it('does not warn about XP on a case already done', () => {
    seed({ casesDone: [open.id], xp: 40 })
    renderAt(`/cases/${open.id}`)
    fireEvent.click(screen.getByRole('button', { name: 'Show the model answer' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Model answer' })).toBeInTheDocument()
  })
})

describe('Sources', () => {
  it('links each source with a label and an accessible name that starts with it', () => {
    renderAt(`/cases/${access.id}`)
    const refs = loadReferences()
    const section = screen.getByRole('heading', { level: 2, name: 'Sources' }).closest('section')!
    expect(within(section).getAllByRole('link')).toHaveLength(access.sources.length)
    for (const id of access.sources) {
      const ref = refs.find((r) => r.id === id)!
      const label = sourceLabel(ref.apa)
      const link = within(section).getByRole('link', {
        name: `${label}. Source: ${ref.apa} (opens in a new tab)`,
      })
      expect(link).toHaveTextContent(label)
      expect(link).toHaveAttribute('href', ref.url)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
  })
})
