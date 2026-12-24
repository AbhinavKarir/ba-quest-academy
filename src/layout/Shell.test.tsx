import { lazy, Suspense } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, Link, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FOOTER_TEXT } from './footerText'
import { RouteErrorBoundary, RouteLoading } from './RouteBoundary'
import { Shell } from './Shell'

function renderShell(children = 'content') {
  return render(
    <MemoryRouter>
      <Shell>{children}</Shell>
    </MemoryRouter>,
  )
}

describe('Shell', () => {
  it('renders the trademark footer verbatim', () => {
    renderShell()
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === FOOTER_TEXT)).toBeInTheDocument()
  })

  it('has a Site links list in the footer: How to use the site, My work, References, About, Privacy, Accessibility, Credits, Send feedback by email', () => {
    renderShell()
    const nav = screen.getByRole('navigation', { name: 'Site' })
    const items = within(nav).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual(['How to use the site', 'My work', 'References', 'About', 'Privacy', 'Accessibility', 'Credits', 'Send feedback by email'])
    expect(within(nav).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about')
    expect(nav.textContent).not.toMatch(/·/)
    expect(nav.closest('footer')).not.toBeNull()
  })

  it('marks the brand and trademark names translate="no" (L12)', () => {
    renderShell()
    const footer = screen.getByRole('contentinfo')
    const kept = [...footer.querySelectorAll('[translate="no"]')].map((el) => el.textContent)
    expect(kept).toEqual(
      expect.arrayContaining([
        'BA Quest Academy',
        'International Institute of Business Analysis™',
        'IIBA®',
        'BABOK® Guide',
        'Business Analysis Body of Knowledge®',
        'CBAP®',
        'CCBA®',
        'ECBA™',
      ]),
    )
    expect(screen.getByRole('link', { name: 'BA Quest Academy' })).toHaveAttribute('translate', 'no')
  })

  it('shows the author', () => {
    renderShell()
    expect(screen.getByText('Built by Abhinav Karir')).toBeInTheDocument()
  })

  it('renders its children and the product name', () => {
    renderShell('page body')
    expect(screen.getByText('page body')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'BA Quest Academy' })).toBeInTheDocument()
  })
})

describe('Shell: skip link', () => {
  it('is the first focusable control and moves focus to <main> without changing the route', () => {
    const router = createMemoryRouter([{ path: '/one', element: <Shell>page</Shell> }], { initialEntries: ['/one'] })
    render(<RouterProvider router={router} />)
    const focusable = document.querySelectorAll('a[href], button, input, select, textarea')
    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    expect(focusable[0]).toBe(skip)
    // Round 1: a middle-click or "open in new tab" goes to the home page, not to a not-found "#main" route.
    expect(skip).toHaveAttribute('href', '#/')
    fireEvent.click(skip)
    expect(document.activeElement).toBe(screen.getByRole('main'))
    expect(router.state.location.pathname).toBe('/one')
    expect(router.state.location.hash).toBe('')
  })

  it('sits inside the header landmark, so axe\'s region rule finds no content outside a landmark', () => {
    renderShell()
    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    expect(skip.closest('header')).toBe(screen.getByRole('banner'))
    expect(screen.getByRole('banner').querySelector('a[href], button')).toBe(skip)
  })
})

describe('Shell: focus on route change', () => {
  function renderRoutes(initial = '/one') {
    const page = (title: string | null, to: string) => (
      <Shell>
        {title && <h1>{title}</h1>}
        <Link to={to}>Go</Link>
      </Shell>
    )
    const router = createMemoryRouter(
      [
        { path: '/one', element: page('Page one', '/two') },
        { path: '/two', element: page('Page two', '/plain') },
        { path: '/plain', element: page(null, '/one') },
      ],
      { initialEntries: [initial] },
    )
    render(<RouterProvider router={router} />)
    return router
  }

  it('does not move focus on first load', () => {
    renderRoutes()
    expect(document.activeElement).toBe(document.body)
  })

  it("moves focus to the new page's h1 when the route changes", () => {
    renderRoutes()
    fireEvent.click(screen.getByRole('link', { name: 'Go' }))
    const h1 = screen.getByRole('heading', { level: 1, name: 'Page two' })
    expect(document.activeElement).toBe(h1)
    expect(h1).toHaveAttribute('tabindex', '-1')
  })

  it('moves focus to <main> when the new page has no h1', () => {
    renderRoutes('/two')
    fireEvent.click(screen.getByRole('link', { name: 'Go' }))
    expect(document.activeElement).toBe(screen.getByRole('main'))
  })

  it('moves focus on Back too', () => {
    const router = renderRoutes()
    fireEvent.click(screen.getByRole('link', { name: 'Go' }))
    act(() => {
      void router.navigate(-1)
    })
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Page one' }))
  })
})

describe('RouteFocus with a lazy route', () => {
  // HashRouter keeps its default transitions (the old page stays until the new one is ready); the
  // non-transition run shows the Loading fallback first, which is when RouteFocus's place matters.
  it.each([
    ['with router transitions (the default)', undefined],
    ['without transitions (Loading shows first)', false],
  ])("focuses the lazy page's h1 once it has loaded, not before: %s", async (_label, useTransitions) => {
    let resolve!: (m: { default: () => React.JSX.Element }) => void
    const LazyTwo = lazy(() => new Promise<{ default: () => React.JSX.Element }>((r) => (resolve = r)))
    render(
      <MemoryRouter initialEntries={['/one']} useTransitions={useTransitions}>
        <Shell>
          <Routes>
            <Route path="/one" element={<><h1>Page one</h1><Link to="/two">Go</Link></>} />
            <Route path="/two" element={<LazyTwo />} />
          </Routes>
        </Shell>
      </MemoryRouter>,
    )
    const go = screen.getByRole('link', { name: 'Go' })
    go.focus()
    fireEvent.click(go)
    expect(screen.queryByRole('heading', { level: 1, name: 'Page two' })).not.toBeInTheDocument()
    if (useTransitions === false) expect(screen.getByTestId('route-loading')).toBeInTheDocument()
    // Not moved to <main> (or anywhere) while the page is still loading.
    expect(document.activeElement).not.toBe(screen.getByRole('main'))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
      resolve({ default: () => <h1>Page two</h1> })
    })
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Page two' })
    expect(document.activeElement).toBe(h1)
  })
})

describe('RouteErrorBoundary', () => {
  afterEach(() => vi.restoreAllMocks())

  const broken = () => lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))

  it('the Loading status is in place empty, then filled, so it is announced (B14)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Never = lazy(() => new Promise<never>(() => {}))
    render(
      <MemoryRouter>
        <Suspense fallback={<RouteLoading />}>
          <Never />
        </Suspense>
      </MemoryRouter>,
    )
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()
    expect(await screen.findByText('Loading…')).toBe(status)
  })

  it('shows Loading while a page chunk loads', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Never = lazy(() => new Promise<never>(() => {}))
    render(
      <MemoryRouter>
        <Suspense fallback={<RouteLoading />}>
          <Never />
        </Suspense>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Loading…')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('inside the Shell, a failed page chunk shows the message and keeps nav and footer, with no error details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = broken()
    render(
      <MemoryRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<Broken />} />
          </Routes>
        </Shell>
      </MemoryRouter>,
    )
    const h1 = await screen.findByRole('heading', { level: 1, name: 'This page didn’t load.' })
    expect(document.activeElement).toBe(h1)
    expect(screen.queryByText(/dynamically imported module/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === FOOTER_TEXT)).toBeInTheDocument()
    expect(document.title).toBe("Page didn’t load | BA Quest Academy")
  })

  it('has "Try again" next to "Reload the page"', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = broken()
    render(
      <MemoryRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<Broken />} />
          </Routes>
        </Shell>
      </MemoryRouter>,
    )
    const reload = await screen.findByRole('button', { name: 'Reload the page' })
    const retry = screen.getByRole('button', { name: 'Try again' })
    expect(retry.parentElement).toBe(reload.parentElement)
  })

  // The error screen replaces RouteFocus; the next page must still get focus.
  describe('focus after the error screen', () => {
    function renderFailingThenNav(initial: string) {
      const Broken = broken()
      render(
        <MemoryRouter initialEntries={[initial]}>
          <Shell>
            <Routes>
              <Route path="/one" element={<><h1>Page one</h1><Link to="/broken">Go broken</Link></>} />
              <Route path="/broken" element={<Broken />} />
              <Route path="/two" element={<h1>Page two</h1>} />
            </Routes>
          </Shell>
          <Link to="/two">To two</Link>
          <Link to="/one">To one</Link>
        </MemoryRouter>,
      )
    }

    it.each([
      ['a failed first load', '/broken'],
      ['a failed navigation', '/one'],
    ])('after %s, navigating to another route focuses its h1', async (_label, initial) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      renderFailingThenNav(initial)
      if (initial === '/one') fireEvent.click(screen.getByRole('link', { name: 'Go broken' }))
      const err = await screen.findByRole('heading', { level: 1, name: 'This page didn’t load.' })
      expect(document.activeElement).toBe(err)
      fireEvent.click(screen.getByRole('link', { name: 'To two' }))
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Page two' })
      expect(document.activeElement).toBe(h1)
    })

    it('going back to the page shown before the failure focuses its h1 too', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      renderFailingThenNav('/one')
      fireEvent.click(screen.getByRole('link', { name: 'Go broken' }))
      await screen.findByRole('heading', { level: 1, name: 'This page didn’t load.' })
      fireEvent.click(screen.getByRole('link', { name: 'To one' }))
      const h1 = await screen.findByRole('heading', { level: 1, name: 'Page one' })
      expect(document.activeElement).toBe(h1)
    })
  })

  it('Reload the page reloads; a later route change tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reload = vi.fn()
    const Broken = broken()
    render(
      <MemoryRouter>
        <RouteErrorBoundary reload={reload}>
          <Suspense fallback={<RouteLoading />}>
            <Routes>
              <Route path="/" element={<Broken />} />
              <Route path="/ok" element={<h1>Fine page</h1>} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
        <Link to="/ok">Elsewhere</Link>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Reload the page' }))
    expect(reload).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('link', { name: 'Elsewhere' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Fine page' })).toBeInTheDocument()
    expect(screen.queryByText("This page didn’t load.")).not.toBeInTheDocument()
  })
})
