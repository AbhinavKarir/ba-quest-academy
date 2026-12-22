import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { loadSite, type SiteInfo } from '../content/site'
import { Footer } from './Footer'

function renderFooter(site?: SiteInfo) {
  return render(
    <MemoryRouter>
      <Footer site={site} />
    </MemoryRouter>,
  )
}

describe('Footer: copyright', () => {
  it('ends with the copyright notice, after the author line', () => {
    renderFooter()
    const footer = screen.getByRole('contentinfo')
    const notice = within(footer).getByText('© 2026 Abhinav Karir. All rights reserved.')
    expect(footer.lastElementChild).toBe(notice)
    expect(notice.previousElementSibling?.textContent).toBe('Built by Abhinav Karir')
  })
})

describe('Footer: Send feedback by email', () => {
  it('links to an email to the site address, with the subject "BA Quest Academy feedback"', () => {
    renderFooter({ ...loadSite(), email: 'x@example.com' })
    const nav = screen.getByRole('navigation', { name: 'Site' })
    const link = within(nav).getByRole('link', { name: 'Send feedback by email' })
    expect(link).toHaveAttribute('href', 'mailto:x@example.com?subject=BA%20Quest%20Academy%20feedback')
  })

  it('is hidden while the email is not set', () => {
    renderFooter({ ...loadSite(), email: null })
    expect(screen.queryByRole('link', { name: /Send feedback/ })).toBeNull()
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
  })
})
