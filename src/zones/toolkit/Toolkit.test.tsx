import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadReferences } from '../../content/load'
import { loadGlossary, loadInterview, loadTemplates } from '../../content/toolkit'
import { sourceLabel } from '../levels/sourceLabel'
import { Toolkit } from './Toolkit'

function renderPage() {
  return render(
    <MemoryRouter>
      <Toolkit />
    </MemoryRouter>,
  )
}

const templates = loadTemplates()
const glossary = loadGlossary()
const interview = loadInterview()

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Toolkit page', () => {
  it('has an h1 that can take focus and the five sections', () => {
    renderPage()
    const h1 = screen.getByRole('heading', { level: 1, name: 'Toolkit' })
    expect(h1).toHaveAttribute('tabindex', '-1')
    for (const name of ['Templates', 'Glossary', 'Interview questions', 'Cheat sheet']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
  })

  it('shows every template in its own panel with a Copy button', () => {
    renderPage()
    for (const t of templates) {
      expect(screen.getByRole('heading', { level: 3, name: t.title })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: `Copy ${t.title}` })).toBeInTheDocument()
    }
  })

  it('copies a template and says so in a status region that is rendered from the start', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderPage()
    const status = screen.getByTestId('copy-status')
    expect(status).toHaveAttribute('role', 'status')
    expect(status).toHaveTextContent('')
    const t = templates[0]
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: `Copy ${t.title}` }))
    })
    expect(writeText).toHaveBeenCalledWith(t.body)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    expect(status).toHaveTextContent(`Copied ${t.title}.`)
  })

  it('tells the learner to copy by hand when the clipboard rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderPage()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: `Copy ${templates[1].title}` }))
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    expect(screen.getByTestId('copy-status')).toHaveTextContent(
      "Copy didn’t work. Select the text and copy it yourself.",
    )
  })

  it('tells the learner to copy by hand when there is no clipboard API', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
    renderPage()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: `Copy ${templates[0].title}` }))
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    expect(screen.getByTestId('copy-status')).toHaveTextContent(
      "Copy didn’t work. Select the text and copy it yourself.",
    )
  })

  it('lists every glossary term in a dl and counts them', () => {
    renderPage()
    const search = screen.getByRole('searchbox', { name: 'Search the glossary' })
    expect(search).toBeInTheDocument()
    expect(screen.getByTestId('glossary-status')).toHaveTextContent(`${glossary.length} terms`)
    expect(document.querySelectorAll('dl dt')).toHaveLength(glossary.length)
  })

  it('filters by term or definition, ignoring case, and counts the matches', () => {
    renderPage()
    const search = screen.getByRole('searchbox', { name: 'Search the glossary' })
    const status = screen.getByTestId('glossary-status')
    expect(status).toHaveAttribute('role', 'status')
    fireEvent.change(search, { target: { value: 'moscow' } })
    expect(status).toHaveTextContent('1 term')
    expect(status).not.toHaveTextContent('1 terms')
    expect(screen.getByText('MoSCoW', { selector: 'dt' })).toBeInTheDocument()
    // matches a definition only ("Bill Wake" is in INVEST's definition, not in its term)
    fireEvent.change(search, { target: { value: 'BILL WAKE' } })
    const byDef = glossary.filter((g) => /bill wake/i.test(g.term + ' ' + g.definition))
    expect(byDef.length).toBeGreaterThan(0)
    expect(byDef.some((g) => !/bill wake/i.test(g.term))).toBe(true)
    expect(status).toHaveTextContent(byDef.length === 1 ? '1 term' : `${byDef.length} terms`)
    fireEvent.change(search, { target: { value: 'zzzzqq' } })
    expect(status).toHaveTextContent('No terms match.')
    expect(document.querySelectorAll('dl dt')).toHaveLength(0)
    // L10: no empty white panel under "No terms match."
    expect(document.querySelector('dl')).toBeNull()
  })

  it('the glossary search has a name and no autocomplete (L1)', () => {
    renderPage()
    const search = screen.getByLabelText('Search the glossary')
    expect(search).toHaveAttribute('name', 'glossary-search')
    expect(search).toHaveAttribute('autocomplete', 'off')
  })

  it('links a term with a source to its reference, with the lesson-style label', () => {
    renderPage()
    const term = glossary.find((g) => g.sourceId)!
    const ref = loadReferences().find((r) => r.id === term.sourceId)!
    const links = screen.getAllByRole('link', { name: new RegExp(`^${sourceLabel(ref.apa).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.`) })
    expect(links[0]).toHaveAttribute('href', ref.url)
    expect(links[0]).toHaveAttribute('target', '_blank')
  })

  it('shows each interview question as a disclosure with its answer', () => {
    renderPage()
    const items = document.querySelectorAll('details')
    expect(items).toHaveLength(interview.length)
    const first = items[0]
    expect(within(first as HTMLElement).getByText(interview[0].question)).toBeInTheDocument()
    expect(first.querySelector('summary')).not.toBeNull()
  })

  it('links the cheat sheet PDF under the Vite base path and marks it as a download', () => {
    renderPage()
    const link = screen.getByRole('link', { name: 'Download the cheat sheet (PDF, 1 page)' })
    expect(link.getAttribute('href')).toBe(`${import.meta.env.BASE_URL}ba-quest-cheat-sheet.pdf`)
    expect(link).toHaveAttribute('download')
  })

  it('ends with a link to the References page', () => {
    renderPage()
    const link = screen.getByRole('link', { name: 'See every source on the References page.' })
    expect(link).toHaveAttribute('href', '/references')
  })

  it('announces again on a repeat press of the same template (clear, then set)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderPage()
    const status = screen.getByTestId('copy-status')
    const t = templates[0]
    const button = screen.getByRole('button', { name: `Copy ${t.title}` })
    await act(async () => {
      fireEvent.click(button)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    expect(status).toHaveTextContent(`Copied ${t.title}.`)
    // second press: the text is cleared first, so the new text is a fresh announcement
    await act(async () => {
      fireEvent.click(button)
    })
    expect(status).toHaveTextContent('')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    expect(status).toHaveTextContent(`Copied ${t.title}.`)
  })

  it('shows "Copied" on the pressed button for about 2 seconds; its accessible name follows the visible word', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const { unmount } = renderPage()
    const t = templates[0]
    const button = screen.getByRole('button', { name: `Copy ${t.title}` })
    expect(button).toHaveTextContent('Copy')
    await act(async () => {
      fireEvent.click(button)
    })
    expect(button).toHaveTextContent('Copied')
    // WCAG 2.5.3: the name contains the visible text while "Copied" shows.
    expect(button).toHaveAccessibleName(`Copied ${t.title}`)
    // other buttons are unchanged
    expect(screen.getByRole('button', { name: `Copy ${templates[1].title}` })).toHaveTextContent('Copy')
    expect(screen.getByRole('button', { name: `Copy ${templates[1].title}` })).not.toHaveTextContent('Copied')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100)
    })
    expect(button).not.toHaveTextContent('Copied')
    expect(button).toHaveTextContent('Copy')
    expect(button).toHaveAccessibleName(`Copy ${t.title}`)
    // a pending timer is cleaned up on unmount
    await act(async () => {
      fireEvent.click(button)
    })
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not show "Copied" on the button when the copy failed', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
    renderPage()
    const button = screen.getByRole('button', { name: `Copy ${templates[0].title}` })
    await act(async () => {
      fireEvent.click(button)
    })
    expect(button).not.toHaveTextContent('Copied')
  })
})
