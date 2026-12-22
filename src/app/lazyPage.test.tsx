import { act, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Shell } from '../layout/Shell'
import { lazyPage } from './lazyPage'

// Parked item 11: a failed page chunk is tried again, without a full reload.
function failingOnce() {
  let calls = 0
  const load = vi.fn(() => {
    calls += 1
    return calls === 1
      ? Promise.reject(new Error('Failed to fetch dynamically imported module'))
      : Promise.resolve({ Toolkit: () => <h1>Toolkit</h1> })
  })
  return { load, Page: lazyPage(load, 'Toolkit') }
}

function renderApp(Page: React.ComponentType, initial = '/toolkit') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Shell>
        <Routes>
          <Route path="/" element={<><h1>Home</h1><Link to="/toolkit">Toolkit link</Link></>} />
          <Route path="/levels" element={<><h1>Your quest</h1><Link to="/toolkit">Back to Toolkit</Link></>} />
          <Route path="/toolkit" element={<Page />} />
        </Routes>
      </Shell>
      <Link to="/levels">Levels link</Link>
    </MemoryRouter>,
  )
}

describe('lazyPage', () => {
  afterEach(() => vi.restoreAllMocks())

  it('loads the named export', async () => {
    const Page = lazyPage(() => Promise.resolve({ About: () => <h1>About</h1> }), 'About')
    render(<Page />, { wrapper: ({ children }) => <MemoryRouter><Shell>{children}</Shell></MemoryRouter> })
    expect(await screen.findByRole('heading', { level: 1, name: 'About' })).toBeInTheDocument()
  })

  it('after a failure, "Try again" imports the page again and shows it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { load, Page } = failingOnce()
    renderApp(Page)
    expect(await screen.findByRole('heading', { level: 1, name: 'This page didn’t load.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Toolkit' })
    expect(load).toHaveBeenCalledTimes(2)
    // Parked item 14a: the page that loaded on retry takes focus, like any new page.
    expect(document.activeElement).toBe(h1)
  })

  it('after a failure, leaving the error screen and coming back imports the page again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { load, Page } = failingOnce()
    renderApp(Page)
    await screen.findByRole('heading', { level: 1, name: 'This page didn’t load.' })
    fireEvent.click(screen.getByRole('link', { name: 'Levels link' }))
    await screen.findByRole('heading', { level: 1, name: 'Your quest' })
    fireEvent.click(screen.getByRole('link', { name: 'Back to Toolkit' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Toolkit' })).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('a chunk that keeps failing shows the error screen, not a loop of imports', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const load = vi.fn(() => Promise.reject<{ Toolkit: React.ComponentType }>(new Error('offline')))
    renderApp(lazyPage(load, 'Toolkit'))
    await screen.findByRole('heading', { level: 1, name: 'This page didn’t load.' })
    await act(async () => new Promise((r) => setTimeout(r, 20)))
    expect(load).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('heading', { level: 1, name: 'This page didn’t load.' })
    await act(async () => new Promise((r) => setTimeout(r, 20)))
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('a page that loaded is not imported again', async () => {
    const load = vi.fn(() => Promise.resolve({ Toolkit: () => <h1>Toolkit</h1> }))
    const Page = lazyPage(load, 'Toolkit')
    renderApp(Page)
    await screen.findByRole('heading', { level: 1, name: 'Toolkit' })
    fireEvent.click(screen.getByRole('link', { name: 'Levels link' }))
    await screen.findByRole('heading', { level: 1, name: 'Your quest' })
    fireEvent.click(screen.getByRole('link', { name: 'Back to Toolkit' }))
    await screen.findByRole('heading', { level: 1, name: 'Toolkit' })
    await act(async () => {})
    expect(load).toHaveBeenCalledTimes(1)
  })
})
