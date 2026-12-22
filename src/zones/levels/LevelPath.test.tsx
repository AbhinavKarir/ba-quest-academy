import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLevels } from '../../content/levels'
import { __resetProgressMemoryForTests, defaultProgress, saveProgress, type Progress } from '../../progress/store'
import { LevelPath } from './LevelPath'

const levels = loadLevels()

function renderPath(p?: Partial<Progress>) {
  if (p) saveProgress({ ...defaultProgress(), ...p })
  return render(
    <MemoryRouter>
      <LevelPath />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  // Streaks are read against today in Toronto: pin today to 20 December 2026 (noon there).
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-20T17:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('LevelPath', () => {
  it('puts the h1 first in the DOM, before the progress aside', () => {
    renderPath()
    const h1 = screen.getByRole('heading', { level: 1, name: 'Your quest' })
    const progress = screen.getByRole('heading', { name: 'Your progress' })
    expect(h1.compareDocumentPosition(progress) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('gives no row an "undefined" class', () => {
    renderPath({ completedLevels: ['the-card'] })
    for (const el of document.querySelectorAll('li > *')) expect(el.className).not.toMatch(/undefined/)
  })

  it('does not move focus on a plain visit', () => {
    renderPath()
    expect(document.activeElement).toBe(document.body)
  })

  it('shows the heading and lede', () => {
    renderPath()
    expect(screen.getByRole('heading', { level: 1, name: 'Your quest' })).toBeInTheDocument()
    expect(
      screen.getByText('Each level is one skill, one banking scenario and a short quiz.'),
    ).toBeInTheDocument()
  })

  it('shows one row per level with title, scenario and tile', () => {
    renderPath()
    for (const l of levels) {
      expect(screen.getByRole('heading', { level: 2, name: `Level ${l.n}: ${l.title}` })).toBeInTheDocument()
      expect(screen.getByText(l.scenario)).toBeInTheDocument()
    }
  })

  it('row tiles are decorative: the row text already names the level and its state (L11)', () => {
    const { container } = renderPath()
    expect(screen.queryAllByRole('img')).toHaveLength(0)
    const rows = container.querySelectorAll('ol li')
    for (const l of levels) {
      const tile = rows[l.n - 1].querySelector('span[aria-hidden="true"]')
      expect(tile, `Level ${l.n}`).toHaveTextContent(String(l.n))
    }
  })

  it('with no progress: Level 1 is Next up and a link, the rest are Locked and not links', () => {
    renderPath()
    const first = screen.getByRole('link', { name: /Level 1: The Card/ })
    expect(first).toHaveAttribute('href', '#/levels/the-card')
    expect(within(first).getByText('Next up')).toBeInTheDocument()
    expect(screen.getAllByText('Locked')).toHaveLength(levels.length - 1)
    expect(screen.queryByRole('link', { name: /Level 2: The Why/ })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Level 2: The Why' })).toBeInTheDocument()
  })

  it('shows Done, Next up and Locked for a mid-way learner', () => {
    renderPath({ completedLevels: ['the-card'], xp: 70, streak: { count: 2, lastDay: '2026-12-20' } })
    const one = screen.getByRole('link', { name: /Level 1: The Card/ })
    expect(one).toHaveAttribute('href', '#/levels/the-card')
    expect(within(one).getByText('Done')).toBeInTheDocument()
    const two = screen.getByRole('link', { name: /Level 2: The Why/ })
    expect(within(two).getByText('Next up')).toBeInTheDocument()
    expect(screen.getAllByText('Locked')).toHaveLength(levels.length - 2)
  })

  it('shows the progress panel', () => {
    renderPath({ completedLevels: ['the-card'], xp: 70, streak: { count: 2, lastDay: '2026-12-20' } })
    expect(screen.getByRole('heading', { name: 'Your progress' })).toBeInTheDocument()
    expect(screen.getByText('70')).toBeInTheDocument()
    expect(screen.getByText('XP')).toBeInTheDocument()
    expect(screen.getByText(`1 of ${levels.length} levels done.`)).toBeInTheDocument()
    expect(screen.getByText('Streak: 2 days.')).toBeInTheDocument()
  })

  it('uses the singular for a one-day streak and handles none', () => {
    renderPath({ streak: { count: 1, lastDay: '2026-12-20' } })
    expect(screen.getByText('Streak: 1 day.')).toBeInTheDocument()
  })

  it('shows a lapsed streak as 0 days', () => {
    renderPath({ streak: { count: 5, lastDay: '2026-12-18' } })
    expect(screen.getByText('Streak: 0 days.')).toBeInTheDocument()
  })

  it('still counts a streak last moved yesterday', () => {
    renderPath({ streak: { count: 3, lastDay: '2026-12-19' } })
    expect(screen.getByText('Streak: 3 days.')).toBeInTheDocument()
  })

  it('shows 0 days for a fresh start', () => {
    renderPath()
    expect(screen.getByText('Streak: 0 days.')).toBeInTheDocument()
    expect(screen.getByText(`0 of ${levels.length} levels done.`)).toBeInTheDocument()
  })

  it('always offers Expert mode', () => {
    renderPath()
    const expert = screen.getByRole('link', { name: /Expert mode/ })
    expect(expert).toHaveAttribute('href', '#/levels/expert')
    expect(within(expert).getByText('For experienced BAs: spot the defect in a mixed backlog.')).toBeInTheDocument()
  })

  it('does not show a leaderboard teaser', () => {
    renderPath()
    expect(screen.queryByText('This week')).not.toBeInTheDocument()
  })
})
