import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'

// Exact footer text from the plan's Global Constraints (kept literal on purpose).
const FOOTER =
  'BA Quest Academy is an independent educational project and is not affiliated with, endorsed by, or sponsored by International Institute of Business Analysis™ (IIBA®). IIBA®, BABOK® Guide, Business Analysis Body of Knowledge®, CBAP®, CCBA® and ECBA™ are trademarks owned by International Institute of Business Analysis.'

afterEach(() => {
  window.location.hash = ''
})

describe('App routes (final fix 5)', () => {
  it.each([
    ['#/', 'Write user stories that ship.'],
    ['#/practice', 'Story Lab'],
    ['#/levels', 'Your quest'],
    ['#/levels/the-card', 'Level 1: The Card'],
    ['#/levels/expert', 'Expert mode'],
    ['#/levels/nope', 'Page not found'],
    ['#/challenges', 'Challenges'],
    ['#/challenges/stub-reason', 'A reason that isn’t a reason'],
    ['#/challenges/nope', 'Page not found'],
    ['#/toolkit', 'Toolkit'],
    ['#/cases', 'Case studies'],
    ['#/cases/open-banking-consent', 'Open banking consent'],
    ['#/cases/nope', 'Page not found'],
    ['#/leaderboard', 'Leaderboard'],
    ['#/references', 'References'],
    ['#/about', 'About'],
    ['#/guide', 'How to use the site'],
    ['#/my-work', 'My work'],
    ['#/privacy', 'Privacy'],
    ['#/accessibility', 'Accessibility'],
    ['#/credits', 'Credits'],
    ['#/no-such-page', 'Page not found'],
  ])('%s renders its page with the exact footer and author', async (hash, heading) => {
    window.location.hash = hash
    render(<App />)
    // Zone pages are lazy: wait for the page chunk before checking.
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === FOOTER)).toBeInTheDocument()
    expect(screen.getByText('Built by Abhinav Karir')).toBeInTheDocument()
    // the copyright notice is the footer's last line on every route.
    const notice = screen.getByText('© 2026 Abhinav Karir. All rights reserved.')
    expect(notice.closest('footer')?.lastElementChild).toBe(notice)
  })

  it.each([
    ['#/nope', 'That page doesn’t exist.'],
  ])('%s placeholder has its sentence and a link to the Story Lab', async (hash, sentence) => {
    window.location.hash = hash
    render(<App />)
    expect(await screen.findByText(sentence)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the Story Lab' })).toHaveAttribute('href', '#/practice')
  })

  it('#/leaderboard opens on My best and no longer shows the placeholder', async () => {
    window.location.hash = '#/leaderboard'
    render(<App />)
    expect(await screen.findByRole('button', { name: 'My best' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText(/opens soon/)).toBeNull()
  })

  it('the not-found page also links back to the start', () => {
    window.location.hash = '#/nope'
    render(<App />)
    expect(screen.getByRole('link', { name: 'Back to the start' })).toHaveAttribute('href', '#/')
  })

  // every route names its page in the tab title, brand last.
  it.each([
    ['#/', 'BA Quest Academy | Practise writing user stories'],
    ['#/practice', 'Story Lab | BA Quest Academy'],
    ['#/levels', 'Levels | BA Quest Academy'],
    ['#/levels/the-card', 'Level 1: The Card | BA Quest Academy'],
    ['#/levels/the-why', 'Level 2: The Why (locked) | BA Quest Academy'],
    ['#/levels/expert', 'Expert mode | BA Quest Academy'],
    ['#/levels/nope', 'Page not found | BA Quest Academy'],
    ['#/challenges', 'Challenges | BA Quest Academy'],
    ['#/challenges/stub-reason', 'A reason that isn’t a reason | BA Quest Academy'],
    ['#/challenges/nope', 'Page not found | BA Quest Academy'],
    ['#/toolkit', 'Toolkit | BA Quest Academy'],
    ['#/cases', 'Case studies | BA Quest Academy'],
    ['#/cases/open-banking-consent', 'Open banking consent | BA Quest Academy'],
    ['#/cases/nope', 'Page not found | BA Quest Academy'],
    ['#/leaderboard', 'Leaderboard | BA Quest Academy'],
    ['#/references', 'References | BA Quest Academy'],
    ['#/about', 'About | BA Quest Academy'],
    ['#/guide', 'How to use the site | BA Quest Academy'],
    ['#/my-work', 'My work | BA Quest Academy'],
    ['#/privacy', 'Privacy | BA Quest Academy'],
    ['#/accessibility', 'Accessibility | BA Quest Academy'],
    ['#/credits', 'Credits | BA Quest Academy'],
    ['#/no-such-page', 'Page not found | BA Quest Academy'],
  ])('%s sets the document title', async (hash, title) => {
    document.title = 'stale'
    window.location.hash = hash
    render(<App />)
    await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(document.title).toBe(title))
  })

  it('the title follows the page when navigating from the nav', async () => {
    window.location.hash = '#/'
    render(<App />)
    await screen.findByRole('heading', { level: 1, name: 'Write user stories that ship.' })
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Toolkit' }))
    await screen.findByRole('heading', { level: 1, name: 'Toolkit' })
    expect(document.title).toBe('Toolkit | BA Quest Academy')
  })

  it('navigating to lazy zone pages from the nav moves focus to each page h1', async () => {
    window.location.hash = '#/'
    render(<App />)
    await screen.findByRole('heading', { level: 1, name: 'Write user stories that ship.' })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const [link, heading] of [
      ['Levels', 'Your quest'],
      ['Story Lab', 'Story Lab'],
      ['Challenges', 'Challenges'],
      ['Case studies', 'Case studies'],
      ['Toolkit', 'Toolkit'],
    ]) {
      fireEvent.click(within(nav).getByRole('link', { name: link }))
      const h1 = await screen.findByRole('heading', { level: 1, name: heading })
      expect(document.activeElement).toBe(h1)
    }
  })
})
