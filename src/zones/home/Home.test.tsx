import { describe, it, expect, beforeEach } from 'vitest'
import { render as rtlRender, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { loadLevels } from '../../content/levels'
import { __resetProgressMemoryForTests, defaultProgress, saveProgress } from '../../progress/store'
import { Home, SAMPLE_STORY } from './Home'
import { checkStory } from '../../coach/checkStory'

const render = (ui: ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>)

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
})

describe('Home', () => {
  it('shows the exact headline and lede', () => {
    render(<Home />)
    expect(screen.getByRole('heading', { level: 1, name: 'Write user stories that ship.' })).toBeInTheDocument()
    expect(screen.getByText('A free practice game for aspiring business analysts.')).toBeInTheDocument()
  })

  it('links both buttons to the right hashes', () => {
    render(<Home />)
    expect(screen.getByRole('link', { name: 'Start Level 1' })).toHaveAttribute('href', '#/levels/the-card')
    expect(screen.getByRole('link', { name: 'Open the Story Lab' })).toHaveAttribute('href', '#/practice')
  })

  it('says Continue Level N after a level is done, and Review the levels at the end', () => {
    saveProgress({ ...defaultProgress(), completedLevels: ['the-card'] })
    const { unmount } = render(<Home />)
    expect(screen.getByRole('link', { name: 'Continue Level 2' })).toHaveAttribute('href', '#/levels/the-why')
    unmount()
    saveProgress({ ...defaultProgress(), completedLevels: loadLevels().map((l) => l.id) })
    render(<Home />)
    expect(screen.getByRole('link', { name: 'Review the levels' })).toHaveAttribute('href', '#/levels')
  })

  it('level tiles reflect progress', () => {
    saveProgress({ ...defaultProgress(), completedLevels: ['the-card'] })
    render(<Home />)
    expect(screen.getByRole('img', { name: 'Level 1, done' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Level 2, next' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Level 3, locked' })).toBeInTheDocument()
  })

  it('the sample story gets exactly two cards, one firm and one hint', () => {
    render(<Home />)
    expect(SAMPLE_STORY).toBe(
      'As a chequing account holder, I want to get a text quickly when my balance drops below $100',
    )
    expect(checkStory(SAMPLE_STORY).slice(0, 2).map((f) => f.severity)).toEqual(['firm', 'hint'])
    expect(screen.getAllByText('Fix this before saving')).toHaveLength(1)
    expect(screen.getAllByText('Worth a look')).toHaveLength(1)
  })

  it('shows seven level tiles, only the first active', () => {
    render(<Home />)
    expect(screen.getByRole('img', { name: 'Level 1, next' })).toBeInTheDocument()
    for (let n = 2; n <= 7; n++) {
      expect(screen.getByRole('img', { name: `Level ${n}, locked` })).toBeInTheDocument()
    }
  })

  it('shows the so-that finding that checkStory produces for the sample story', () => {
    render(<Home />)
    expect(screen.getByText('Story Lab')).toBeInTheDocument()
    expect(screen.getByText('The coach is reading')).toBeInTheDocument()
    expect(screen.getByText(SAMPLE_STORY)).toBeInTheDocument()
    const soThat = checkStory(SAMPLE_STORY).find((f) => /so.?that|reason/i.test(`${f.ruleId} ${f.criterion}`))
    expect(soThat).toBeDefined()
    expect(screen.getByText(soThat!.criterion)).toBeInTheDocument()
  })

  it('uses the hero layout class that collapses to one column below 700px', () => {
    const { container } = render(<Home />)
    expect(container.querySelector('section')?.className).toMatch(/hero/)
  })

  it('hides the decorative figure from assistive tech', () => {
    const { container } = render(<Home />)
    const fig = container.querySelector('[data-testid="hero-figure"]')
    expect(fig).toHaveAttribute('aria-hidden', 'true')
  })

  it("says in plain text what you'll practise, below the hero", () => {
    render(<Home />)
    const p = screen.getByTestId('home-practise')
    expect(p.textContent).toBe(
      "You’ll practise writing user stories and acceptance criteria for fictional Canadian banking scenarios. A rule-based coach checks the structure of each story and explains what to fix. Everything runs in your browser, with no sign-up.",
    )
    expect(p.closest('section')).toHaveAttribute('aria-labelledby', 'home-zones')
  })

  it('keeps the figure out of the headline row so the h1 gets the full column', () => {
    const { container } = render(<Home />)
    const h1 = screen.getByRole('heading', { level: 1 })
    const fig = container.querySelector('[data-testid="hero-figure"]')!
    expect(h1.parentElement?.className).not.toMatch(/headRow/)
    // The figure sits in its own row with its Pause control, above the h1 in the intro column.
    expect(fig.parentElement?.parentElement).toBe(h1.parentElement)
    expect(h1.compareDocumentPosition(fig) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
  })

  it('shows the entrance sample as compact coach cards (no why/example)', () => {
    render(<Home />)
    expect(screen.getByText('Fix this before saving')).toBeInTheDocument()
    expect(screen.queryByText('Why it matters')).not.toBeInTheDocument()
    expect(screen.queryByText('Example')).not.toBeInTheDocument()
  })

  it('has a Zones section with the five zone links and descriptions', () => {
    render(<Home />)
    const zones = screen.getByRole('region', { name: 'Zones' })
    expect(within(zones).getByRole('heading', { level: 2, name: 'Zones' })).toBeInTheDocument()
    const expected: Record<string, string> = {
      Learn: '/levels',
      Practice: '/practice',
      Challenges: '/challenges',
      'Case studies': '/cases',
      Toolkit: '/toolkit',
    }
    const links = within(zones).getAllByRole('link')
    expect(links).toHaveLength(5)
    for (const [name, to] of Object.entries(expected)) {
      const link = within(zones).getByRole('link', { name: new RegExp(`^${name}`) })
      expect(link).toHaveAttribute('href', to)
      expect(link.textContent!.length).toBeGreaterThan(name.length + 10)
    }
  })

  it('shows Last updated from content/site.json, spelled out, in a time element', () => {
    render(<Home />)
    const line = screen.getByText(/^Last updated/)
    expect(line).toHaveTextContent('Last updated 22 December 2026')
    const time = line.querySelector('time')
    expect(time).toHaveAttribute('datetime', '2026-12-22')
    expect(time).toHaveAttribute('dateTime', '2026-12-22')
    expect(time).toHaveTextContent('22 December 2026')
  })
})
