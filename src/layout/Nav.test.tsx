import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLevels } from '../content/levels'
import { __resetProgressMemoryForTests, defaultProgress, saveProgress } from '../progress/store'
import { FOOTER_TEXT } from './footerText'
import { Nav } from './Nav'
import { Shell } from './Shell'

function renderNav(path = '/levels') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Nav />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
})

describe('Nav', () => {
  it('shows the wordmark, the six links (Leaderboard last) and the Start Level 1 button', () => {
    renderNav()
    expect(screen.getByRole('link', { name: 'BA Quest Academy' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Levels' })).toHaveAttribute('href', '/levels')
    expect(screen.getByRole('link', { name: 'Story Lab' })).toHaveAttribute('href', '/practice')
    expect(screen.getByRole('link', { name: 'Challenges' })).toHaveAttribute('href', '/challenges')
    expect(screen.getByRole('link', { name: 'Case studies' })).toHaveAttribute('href', '/cases')
    expect(screen.getByRole('link', { name: 'Toolkit' })).toHaveAttribute('href', '/toolkit')
    expect(screen.getByRole('link', { name: 'Leaderboard' })).toHaveAttribute('href', '/leaderboard')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Levels', 'Story Lab', 'Challenges', 'Case studies', 'Toolkit', 'Leaderboard', 'Start Level 1',
    ])
    expect(screen.getByRole('link', { name: 'Start Level 1' })).toHaveAttribute('href', '#/levels/the-card')
  })

  it('splits the wordmark into separate word elements but keeps one accessible name', () => {
    renderNav()
    const mark = screen.getByRole('link', { name: 'BA Quest Academy' })
    const words = Array.from(mark.children).map((c) => c.textContent)
    expect(words).toEqual(['BA', 'Quest', 'Academy'])
  })

  it('marks only the current route with aria-current="page"', () => {
    renderNav('/practice')
    expect(screen.getByRole('link', { name: 'Story Lab' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Levels' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Toolkit' })).not.toHaveAttribute('aria-current')
  })

  it('marks Leaderboard as the current page on its route', () => {
    renderNav('/leaderboard')
    expect(screen.getByRole('link', { name: 'Leaderboard' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Toolkit' })).not.toHaveAttribute('aria-current')
  })

  it('the phone menu lists six links plus the call to action', () => {
    renderNav()
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getAllByRole('link')).toHaveLength(7)
    expect(within(nav).getAllByRole('link').slice(0, 6).map((a) => a.textContent)).toEqual([
      'Levels', 'Story Lab', 'Challenges', 'Case studies', 'Toolkit', 'Leaderboard',
    ])
  })

  it('marks the zone link for a nested route (a case study) as current', () => {
    renderNav('/cases/open-banking')
    expect(screen.getByRole('link', { name: 'Case studies' })).toHaveAttribute('aria-current', 'page')
  })

  it('Menu button toggles aria-expanded and the open state of the link list', () => {
    renderNav()
    const menu = screen.getByRole('button', { name: 'Menu' })
    const list = document.getElementById(menu.getAttribute('aria-controls')!)!
    expect(list).toBeInTheDocument()
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(list).toHaveAttribute('data-open', 'false')
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    expect(list).toHaveAttribute('data-open', 'true')
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(list).toHaveAttribute('data-open', 'false')
  })

  it('Escape closes the menu and returns focus to the Menu button', () => {
    renderNav()
    const menu = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(menu)
    const link = screen.getByRole('link', { name: 'Toolkit' })
    link.focus()
    fireEvent.keyDown(link, { key: 'Escape' })
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(menu).toHaveFocus()
  })

  it('closes the menu when the route changes', () => {
    renderNav('/levels')
    const menu = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('link', { name: 'Story Lab' }))
    expect(menu).toHaveAttribute('aria-expanded', 'false')
  })

  it('does not reopen the menu when going Back to the route it was opened on', () => {
    const router = createMemoryRouter([{ path: '*', element: <Nav /> }], { initialEntries: ['/'] })
    render(<RouterProvider router={router} />)
    const menu = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('link', { name: 'Levels' }))
    expect(router.state.location.pathname).toBe('/levels')
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    act(() => {
      void router.navigate(-1)
    })
    expect(router.state.location.pathname).toBe('/')
    expect(menu).toHaveAttribute('aria-expanded', 'false')
  })

  it('says Continue Level N once a level is done, and Review the levels when all are', () => {
    saveProgress({ ...defaultProgress(), completedLevels: ['the-card'] })
    const { unmount } = renderNav()
    expect(screen.getByRole('link', { name: 'Continue Level 2' })).toHaveAttribute('href', '#/levels/the-why')
    unmount()
    saveProgress({ ...defaultProgress(), completedLevels: loadLevels().map((l) => l.id) })
    renderNav()
    expect(screen.getByRole('link', { name: 'Review the levels' })).toHaveAttribute('href', '#/levels')
  })

  it('Start Level 1 is the shared primary Button (same press motion), as a link to Level 1', () => {
    renderNav()
    const cta = screen.getByRole('link', { name: 'Start Level 1' })
    expect(cta).toHaveAttribute('href', '#/levels/the-card')
    expect(cta.className).toMatch(/btn/)
    expect(cta.className).toMatch(/primary/)
  })

  it('closes the open menu on a press outside it, and ignores presses inside it', () => {
    render(
      <MemoryRouter initialEntries={['/levels']}>
        <Nav />
        <button>elsewhere</button>
      </MemoryRouter>,
    )
    const menu = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    fireEvent.pointerDown(screen.getByRole('link', { name: 'Toolkit' }))
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    fireEvent.pointerDown(screen.getByRole('button', { name: 'elsewhere' }))
    expect(menu).toHaveAttribute('aria-expanded', 'false')
  })

  it('listens for outside presses only while the menu is open', () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const count = (spy: typeof add) => spy.mock.calls.filter(([t]) => t === 'pointerdown').length
    renderNav()
    const menu = screen.getByRole('button', { name: 'Menu' })
    const before = count(add)
    fireEvent.click(menu)
    expect(count(add)).toBe(before + 1)
    const removedBefore = count(remove)
    fireEvent.click(menu)
    expect(count(remove)).toBe(removedBefore + 1)
    add.mockRestore()
    remove.mockRestore()
  })

  it('moves focus to <main> when a link in the open phone menu closes it', () => {
    render(
      <MemoryRouter initialEntries={['/levels']}>
        <Shell>body</Shell>
      </MemoryRouter>,
    )
    const menu = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(menu)
    const link = screen.getByRole('link', { name: 'Story Lab' })
    link.focus()
    expect(link).toHaveFocus()
    fireEvent.click(link)
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', 'main')
    expect(main).toHaveAttribute('tabindex', '-1')
    expect(main).toHaveFocus()
  })

  it('a route change from outside the menu list also moves focus to the page (one rule in the Shell)', () => {
    render(
      <MemoryRouter initialEntries={['/levels']}>
        <Shell>body</Shell>
      </MemoryRouter>,
    )
    const logo = screen.getByRole('link', { name: 'BA Quest Academy' })
    logo.focus()
    fireEvent.click(logo)
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('lays out banner, main and footer in that order, with the footer as contentinfo', () => {
    render(
      <MemoryRouter>
        <Shell>body</Shell>
      </MemoryRouter>,
    )
    const header = screen.getByRole('banner')
    const main = screen.getByRole('main')
    const footer = screen.getByRole('contentinfo')
    const follows = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(header, main)).toBe(true)
    expect(follows(main, footer)).toBe(true)
    expect(header).toContainElement(screen.getByRole('navigation', { name: 'Main' }))
    expect(main).not.toContainElement(footer)
  })

  it('keeps the footer text unchanged inside the Shell', () => {
    render(
      <MemoryRouter>
        <Shell>body</Shell>
      </MemoryRouter>,
    )
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === FOOTER_TEXT)).toBeInTheDocument()
    expect(screen.getByText('Built by Abhinav Karir')).toBeInTheDocument()
  })
})
