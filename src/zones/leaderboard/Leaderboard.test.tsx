import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { __resetProgressMemoryForTests, defaultProgress, saveProgress } from '../../progress/store'
import { Leaderboard } from './Leaderboard'

function renderPage() {
  return render(
    <MemoryRouter>
      <Leaderboard />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
})

describe('Leaderboard page', () => {
  it('has a focusable h1 and the page title', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Leaderboard' })).toHaveAttribute('tabindex', '-1')
    expect(document.title).toBe('Leaderboard | BA Quest Academy')
  })

  it('starts on My best, with a labelled two-button switch using aria-pressed', () => {
    renderPage()
    const group = screen.getByRole('group', { name: 'Choose a board' })
    const mine = within(group).getByRole('button', { name: 'My best' })
    const online = within(group).getByRole('button', { name: 'Online board' })
    expect(mine).toHaveAttribute('aria-pressed', 'true')
    expect(online).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('heading', { level: 2, name: 'My best' })).toBeInTheDocument()
  })

  it('shows zeros with text labels on a new save', () => {
    renderPage()
    const list = screen.getByRole('list', { name: 'Your best numbers' })
    expect(list).toHaveTextContent('XP0')
    expect(list).toHaveTextContent('Levels finished0 of 7')
    expect(list).toHaveTextContent('Current streak0 days')
    expect(list).toHaveTextContent('Challenges finished0')
    expect(list).toHaveTextContent('Case studies finished0')
    expect(list).toHaveTextContent('Expert questions answered0')
    expect(screen.getByText('No badges yet.')).toBeInTheDocument()
  })

  it('says nothing is sent unless the learner joins the online board', () => {
    renderPage()
    expect(screen.getByText(/Nothing is sent unless you join the online board\./)).toBeInTheDocument()
    expect(screen.queryByText(/Nothing is sent anywhere/)).toBeNull()
  })

  it('shows saved progress, a one-day streak in the singular and the badge names', () => {
    const today = new Date()
    saveProgress({
      ...defaultProgress(),
      xp: 150,
      completedLevels: ['the-card'],
      badges: ['badge-case-study'],
      challengesDone: ['a', 'b'],
      streak: { count: 1, lastDay: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(today) },
    })
    renderPage()
    const list = screen.getByRole('list', { name: 'Your best numbers' })
    expect(list).toHaveTextContent('XP150')
    expect(list).toHaveTextContent('Levels finished1 of 7')
    expect(list).toHaveTextContent('Current streak1 day')
    expect(list).not.toHaveTextContent('1 days')
    expect(screen.getByRole('list', { name: 'Badges' })).toHaveTextContent('Case closed')
    expect(screen.queryByText('No badges yet.')).toBeNull()
  })

  it('Online board shows the switched-off message without config, and My best brings the numbers back', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Online board' }))
    expect(screen.getByRole('button', { name: 'Online board' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'My best' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText("The online board isn’t switched on yet.")).toBeInTheDocument()
    expect(screen.getByText('Your personal board works without it.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Your best numbers' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'My best' }))
    expect(screen.getByRole('list', { name: 'Your best numbers' })).toBeInTheDocument()
  })
})
