import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadReferences } from '../../content/load'
import { loadSite, type SiteInfo } from '../../content/site'
import { About } from './About'
import { Accessibility } from './Accessibility'
import { Credits } from './Credits'
import { Privacy } from './Privacy'
import { References } from './References'

// The Privacy page says whether the online board is switched on; each test sets the config it needs.
const board = vi.hoisted(() => ({ config: null as { url: string; key: string } | null }))
vi.mock('../../leaderboard/config', () => ({ boardConfig: () => board.config }))
afterEach(() => {
  board.config = null
})

function renderAt(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('page headings', () => {
  const pages: [string, () => React.ReactElement][] = [
    ['References', () => <References />],
    ['About', () => <About />],
    ['Privacy', () => <Privacy />],
    ['Accessibility', () => <Accessibility />],
    ['Credits', () => <Credits />],
  ]
  for (const [title, make] of pages) {
    it(`${title} has an h1 that can take focus`, () => {
      renderAt(make())
      const h1 = screen.getByRole('heading', { level: 1, name: title })
      expect(h1).toHaveAttribute('tabindex', '-1')
    })
  }
})

describe('References', () => {
  it('lists open-access sources first, each group sorted by APA text, and shows the total', () => {
    renderAt(<References />)
    const refs = loadReferences()
    const expected = [...refs].sort(
      (a, b) => Number(b.openAccess) - Number(a.openAccess) || a.apa.localeCompare(b.apa),
    )
    const items = screen.getAllByRole('listitem').filter((li) => li.hasAttribute('data-ref'))
    expect(items.map((li) => li.getAttribute('data-ref'))).toEqual(expected.map((r) => r.id))
    expect(screen.getByText(`${refs.length} sources`)).toBeInTheDocument()
  })

  it('marks open access with text, and links every reference', () => {
    renderAt(<References />)
    const refs = loadReferences()
    const open = refs.filter((r) => r.openAccess).length
    expect(screen.getAllByText('Open access')).toHaveLength(open)
    for (const r of refs) {
      const link = screen.getByRole('link', { name: `${r.apa} (opens in a new tab)` })
      expect(link).toHaveAttribute('href', r.url)
      expect(link).toHaveAttribute('target', '_blank')
    }
  })
})

describe('About', () => {
  it('shows the name, bio, scope, author line and LinkedIn link', () => {
    renderAt(<About />)
    const site = loadSite()
    expect(screen.getByText(/was built by Abhinav Karir/)).toBeInTheDocument()
    for (const p of site.bio) expect(screen.getByText(p)).toBeInTheDocument()
    expect(screen.getByText(site.scope)).toBeInTheDocument()
    const li = screen.getByRole('link', { name: 'LinkedIn (opens in a new tab)' })
    expect(li).toHaveAttribute('href', site.linkedin)
    const pf = screen.getByRole('link', { name: 'Portfolio (opens in a new tab)' })
    expect(pf).toHaveAttribute('href', site.portfolio)
  })

  it('hides the photo and email while they are not supplied', () => {
    const site: SiteInfo = { ...loadSite(), photo: null, email: null }
    render(
      <MemoryRouter>
        <About site={site} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('img')).toBeNull()
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
    expect(screen.queryByText(/example\.com|your@|@/)).toBeNull()
  })

  it('shows a photo and an email link when they are set', () => {
    const site: SiteInfo = { ...loadSite(), photo: 'images/abhinav.jpg', email: 'a@b.ca' }
    render(
      <MemoryRouter>
        <About site={site} />
      </MemoryRouter>,
    )
    const img = screen.getByRole('img', { name: 'Abhinav Karir' })
    expect(img.getAttribute('src')).toMatch(/images\/abhinav\.jpg$/)
    expect(screen.getByRole('link', { name: 'a@b.ca' })).toHaveAttribute('href', 'mailto:a@b.ca')
  })

  it('invites feedback by email, to the site address, with the feedback subject', () => {
    renderAt(<About site={{ ...loadSite(), email: 'x@example.com' }} />)
    expect(
      screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Found a mistake or have an idea? Send feedback by email.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Send feedback by email' })).toHaveAttribute(
      'href',
      'mailto:x@example.com?subject=BA%20Quest%20Academy%20feedback',
    )
  })

  it('gives no phone or street address', () => {
    renderAt(<About />)
    expect(screen.queryByText(/\(\d{3}\)|\d{3}-\d{4}/)).toBeNull()
  })
})

describe('Privacy', () => {
  it('names the theme choice this browser keeps (bqa.theme.v1), apart from progress', () => {
    renderAt(<Privacy />)
    const text = (document.body.textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toContain('bqa.theme.v1')
    expect(text).toMatch(/light or dark/i)
  })

  it('says what the site does and does not do', () => {
    renderAt(<Privacy />)
    const text = document.body.textContent ?? ''
    expect(text).toMatch(/no accounts/i)
    expect(text).toMatch(/no ads/i)
    expect(text).toMatch(/analytics/i)
    expect(text).toMatch(/localStorage/)
    expect(text).toMatch(/opt-in/i)
    expect(text).toMatch(/nickname/i)
  })
  it('is honest about hosting, the leaderboard and what is stored', () => {
    renderAt(<Privacy />)
    expect(screen.getByRole('heading', { level: 2, name: 'Hosting' })).toBeInTheDocument()
    expect(document.body.textContent).toMatch(/GitHub logs each visitor’s IP address/)
    const gh = screen.getByRole('link', { name: 'GitHub’s privacy statement (opens in a new tab)' })
    expect(gh).toHaveAttribute('href', 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement')
    expect(document.body.textContent).toMatch(/abhinavkarir\.github\.io/)
    expect(document.body.textContent).toMatch(/your streak and the date you last played/)
    expect(document.body.textContent).not.toMatch(/nickname only/)
  })
  it('says unfinished writing is kept too, and when it is cleared', () => {
    renderAt(<Privacy />)
    expect(document.body.textContent).toMatch(
      /writing you have not finished yet \(in the Story Lab, a lesson task, a Fix the story challenge or a case study\)/,
    )
    expect(document.body.textContent).toMatch(/cleared when you pass it or add it to your backlog/)
  })
})

describe('Privacy: the leaderboard', () => {
  const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ')

  it('says My best stays here and the online board is opt-in, off until switched on, and hosted on Supabase', () => {
    renderAt(<Privacy />)
    expect(screen.getByRole('heading', { level: 2, name: 'The leaderboard' })).toBeInTheDocument()
    expect(text()).toContain('“My best” is worked out from your progress in this browser and never leaves this device.')
    expect(text()).toContain('The online board is opt-in: nothing is sent to it unless you choose to join.')
    expect(text()).toContain('It is switched off until the site owner turns it on.')
    expect(text()).toContain('When it is on, it is hosted on Supabase, a database service.')
    expect(text()).not.toContain('It is switched on.')
  })

  it('says the online board is switched on when it is configured', () => {
    board.config = { url: 'https://example.supabase.co', key: 'sb_publishable_test' }
    renderAt(<Privacy />)
    expect(text()).toContain('The online board is opt-in: nothing is sent to it unless you choose to join.')
    expect(text()).toContain('It is switched on. It is hosted on Supabase, a database service.')
    expect(text()).not.toContain('switched off')
  })

  it('lists exactly what the board stores and what is public', () => {
    renderAt(<Privacy />)
    for (const item of [
      'your nickname',
      'your class code, if you add one',
      'each item you finish, with its points, the time it reached the board, and whether it counts toward this week',
      'when you joined, and when you changed your nickname or class code',
      'a scrambled copy (a SHA-256 hash) of a secret code saved in this browser, so only this browser can change or remove your entry',
    ]) {
      expect(screen.getByText(item)).toBeInTheDocument()
    }
    expect(text()).toContain('Anyone can see your nickname, your class code and your points on the board.')
    expect(text()).toContain("The board’s database stores no email and no IP address.")
  })

  it("is plain that Supabase may keep its own logs, with a link to Supabase's privacy policy", () => {
    renderAt(<Privacy />)
    expect(text()).toContain('Supabase may keep its own server logs and backups, which can include IP addresses, under its own privacy policy.')
    const link = screen.getByRole('link', { name: 'Supabase’s privacy policy (opens in a new tab)' })
    expect(link).toHaveAttribute('href', 'https://supabase.com/privacy')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('explains leaving, forgetting, moderation and what this browser keeps', () => {
    renderAt(<Privacy />)
    expect(text()).toContain('“Leave the board” deletes your nickname and every score from the board.')
    expect(text()).toContain('“Forget on this device”, offered when leaving can’t reach the board, does not: it only removes the board’s data from this browser')
    expect(text()).toContain('The site owner can remove any nickname or class code, or hide an entry from the board, for example')
    expect(text()).toMatch(/localStorage, under the name bqa\.board\.v1/)
    expect(text()).toContain('Clearing site data removes it, but it does not remove you from the board, so leave the board first.')
  })

  it('no longer says the site sends nothing at all, or that the leaderboard does not exist', () => {
    renderAt(<Privacy />)
    expect(text()).not.toMatch(/There is no leaderboard yet/)
    expect(text()).not.toMatch(/It never leaves your device/)
    expect(text()).not.toMatch(/sends nothing about you anywhere\./)
    expect(text()).toContain('unless you join the online leaderboard')
    expect(text()).toContain('the items you have finished, before and after joining, are sent to it')
  })
})

describe('site pages copy rules', () => {
  for (const [name, make] of [
    ['Privacy', () => <Privacy />],
    ['Accessibility', () => <Accessibility />],
    ['Credits', () => <Credits />],
  ] as [string, () => React.ReactElement][]) {
    it(`${name} has no em dashes`, () => {
      renderAt(make())
      expect(document.body.textContent).not.toContain('\u2014')
    })
  }
})

describe('Accessibility', () => {
  it('names the target, the checks and the known gaps, and cites WCAG 2.2', () => {
    renderAt(<Accessibility />)
    const text = document.body.textContent ?? ''
    expect(text).toMatch(/WCAG 2\.2 AA/)
    expect(text).toMatch(/untagged/i)
    expect(text).toMatch(/Safari/)
    expect(text).toMatch(/390 and 360/)
    expect(text).toMatch(/every page has a main heading/)
    expect(text).toMatch(/Chrome only, not in Safari or Firefox/)
    expect(text).not.toMatch(/macOS/)
    const cite = screen.getAllByRole('link').find((a) => a.getAttribute('href')?.includes('new-in-22'))
    expect(cite).toBeDefined()
  })

  it('says a dark theme is available and how its contrast was checked, honestly', () => {
    renderAt(<Accessibility />)
    const text = (document.body.textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toMatch(/dark theme/i)
    expect(text).toMatch(/Appearance/)
    expect(text).toMatch(/automated/i)
  })

  it('lists what the audit fixes made true, without claiming more (B17)', () => {
    renderAt(<Accessibility />)
    const text = document.body.textContent ?? ''
    expect(text).toMatch(/“Skip to main content” link/)
    expect(text).toMatch(/Each page has its own title/)
    expect(text).toMatch(/is still within 5 seconds/)
    expect(text).toMatch(/Pause animation/)
    expect(text).toMatch(/kept in this browser until you pass it or add it/)
    // Round 1: name the editors where focus moves, and scope the one-announcement claim to what is true.
    expect(text).toMatch(
      /After a check on a lesson task, a Fix the story challenge or a case study finds something to fix, focus moves to the first box that needs work/,
    )
    expect(text).toMatch(
      /Pressing Check in the Story Lab or on a case study gives one status message, and a passed lesson task gives one too/,
    )
    expect(text).not.toMatch(/once per check/)
    // A11y audit F4: radios and checkboxes are 24 pixels, not 44.
    expect(text).toMatch(/Radio buttons and checkboxes are 24 pixels/)
    expect(text).toMatch(/axe/)
    expect(text).toMatch(/not the same as full conformance/)
    expect(text).toMatch(/forced colours/i)
  })
})

describe('Accessibility: the leaderboard', () => {
  it('names only the leaderboard checks that ran', () => {
    renderAt(<Accessibility />)
    const text = (document.body.textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toContain(
      'The online board is a table with column headers and a header cell for each row, and your own row says “(you)” in words, not only with colour.',
    )
    expect(text).toContain('After you join or leave the online board, focus moves to its heading and a status message says what happened.')
    expect(text).toContain(
      'A script drove the leaderboard with the keyboard only in Chrome, against a local copy of its database: joining, switching boards, changing the nickname and leaving.',
    )
    expect(text).toContain(
      'A script walked through the levels, challenges, case studies and toolkit with the keyboard and checked that every stop shows a focus ring.',
    )
    expect(text).toContain('A script checked in Chrome that animation is off when reduced motion is on.')
    expect(text).not.toMatch(/I used the leaderboard|I walked through|I measured/)
    expect(text).toContain(
      "axe’s WCAG 2.2 A and AA rules found no problems on the leaderboard at 1280 and 390 pixels: My best, the online board before and after joining, a join error, the rename form and the leave question.",
    )
    expect(text).toContain('The online board was checked only against a local copy of its database, not the real hosted one.')
  })
})

describe('Credits', () => {
  it('names Supabase only as the host when switched on, and PGlite as a test tool', () => {
    renderAt(<Credits />)
    const text = (document.body.textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toContain("Supabase hosts the online board’s database when it is switched on.")
    expect(text).toContain(
      "PGlite (under the Apache License 2.0 or the PostgreSQL License) runs a copy of that database for tests and local trials; it isn’t part of the site.",
    )
  })

  it('credits fonts, Hairline and the code, and says where the music and sound effects come from', () => {
    renderAt(<Credits />)
    for (const name of ['Public Sans', 'Source Serif 4', 'Silkscreen', 'Hairline', 'React', 'Vite', 'Zod']) {
      expect(screen.getAllByText(new RegExp(name)).length).toBeGreaterThan(0)
    }
    expect(screen.getAllByText(/SIL Open Font License 1\.1/).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'SIL Open Font License 1.1 (opens in a new tab)' })).toHaveAttribute('href', 'https://openfontlicense.org')
    for (const holder of ['The Public Sans Project Authors', 'The Silkscreen Project Authors']) {
      expect(document.body.textContent).toContain(holder)
    }
    // Upstream OFL text (adobe-fonts/source-serif LICENSE.md): "Copyright 2014 - 2023 Adobe".
    expect(document.body.textContent).toContain('Source Serif 4 (copyright Adobe)')
    expect(document.body.textContent).not.toContain('Google')
    expect(document.body.textContent).toMatch(/React Router/)
    expect(screen.getByText(/“Dusk Study Loop”, was made in Veena Studio/)).toBeInTheDocument()
    expect(screen.getByText(/The sound effects are original/)).toBeInTheDocument()
    const hairline = screen.getByRole('link', { name: /Hairline.*opens in a new tab/ })
    expect(hairline).toHaveAttribute('href', 'https://github.com/lucasmarkes/hairline')
  })
  it('does not repeat the copyright notice, which is in the footer', () => {
    renderAt(<Credits />)
    expect(document.body.textContent).not.toMatch(/©|All rights reserved/)
  })
})
