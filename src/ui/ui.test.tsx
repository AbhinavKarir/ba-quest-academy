import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Finding } from '../coach/types'
import type { Reference } from '../content/schema'
import { Button, CoachCard, LevelTile, Panel } from './index'

const finding = (severity: Finding['severity']): Finding => ({
  ruleId: 'r1',
  severity,
  criterion: 'Independent',
  message: 'This story depends on another.',
  why: 'Dependent stories block planning.',
  fix: 'Split it so it stands alone.',
  example: 'As a user, I can pay.',
  sourceId: 'src1',
})

const reference: Reference = {
  id: 'src1',
  apa: 'Wake, B. (2003). INVEST in good stories.',
  url: 'https://example.com/invest',
  openAccess: true,
  verified: true,
}

describe('CoachCard', () => {
  it('can relabel firm findings (lesson player) without touching the others', () => {
    render(<CoachCard finding={finding('firm')} compact firmLabel="Fix this to continue" />)
    expect(screen.getByText('Fix this to continue')).toBeInTheDocument()
    expect(screen.queryByText('Fix this before saving')).toBeNull()
  })

  it('a blocking hint (a task gate) gets the firm label and firm tone', () => {
    render(<CoachCard finding={finding('hint')} compact firmLabel="Fix this to continue" blocking />)
    const label = screen.getByText('Fix this to continue')
    expect(label.closest('article')?.className).toMatch(/fix/)
    expect(screen.queryByText('Worth a look')).toBeNull()
  })

  it('a compact card with more offers a More disclosure for why it matters and the example', () => {
    render(<CoachCard finding={finding('hint')} compact more />)
    const btn = screen.getByRole('button', { name: 'More' })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Why it matters')).toBeNull()
    fireEvent.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'true')
    const region = document.getElementById(btn.getAttribute('aria-controls')!)!
    expect(region).toHaveTextContent('Why it matters')
    expect(region).toHaveTextContent('Example')
    fireEvent.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Why it matters')).toBeNull()
  })

  it('a compact card without more has no disclosure (the home page sample)', () => {
    render(<CoachCard finding={finding('hint')} compact />)
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
  })

  it('keeps the default labels when firmLabel is given for a hint', () => {
    render(<CoachCard finding={finding('hint')} firmLabel="Fix this to continue" />)
    expect(screen.getByText('Worth a look')).toBeInTheDocument()
  })

  it.each([
    ['firm', 'Fix this before saving'],
    ['likely', 'Likely issue'],
    ['hint', 'Worth a look'],
  ] as const)('labels %s findings "%s"', (severity, label) => {
    render(<CoachCard finding={finding(severity)} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('shows criterion, message, why, fix and example', () => {
    render(<CoachCard finding={finding('firm')} />)
    expect(screen.getByText('Independent')).toBeInTheDocument()
    expect(screen.getByText('This story depends on another.')).toBeInTheDocument()
    expect(screen.getByText('Why it matters')).toBeInTheDocument()
    expect(screen.getByText('Dependent stories block planning.')).toBeInTheDocument()
    expect(screen.getByText('How to fix')).toBeInTheDocument()
    expect(screen.getByText('Split it so it stands alone.')).toBeInTheDocument()
    expect(screen.getByText('As a user, I can pay.')).toBeInTheDocument()
  })

  it('links the source in a new tab with a descriptive label', () => {
    render(<CoachCard finding={finding('hint')} reference={reference} />)
    const link = screen.getByRole('link', {
      name: `Source: ${reference.apa} (opens in a new tab)`,
    })
    expect(link).toHaveTextContent('Source')
    expect(link).toHaveAttribute('href', reference.url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('omits the source link without a reference', () => {
    render(<CoachCard finding={finding('hint')} />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('compact shows only label, criterion, fix line and the source link', () => {
    render(<CoachCard compact finding={finding('firm')} reference={reference} />)
    expect(screen.getByText('Fix this before saving')).toBeInTheDocument()
    expect(screen.getByText('Independent')).toBeInTheDocument()
    expect(screen.getByText('Split it so it stands alone.')).toBeInTheDocument()
    expect(screen.queryByText('This story depends on another.')).not.toBeInTheDocument()
    expect(screen.queryByText('Why it matters')).not.toBeInTheDocument()
    expect(screen.queryByText('How to fix')).not.toBeInTheDocument()
    expect(screen.queryByText('Example')).not.toBeInTheDocument()
    const link = screen.getByRole('link', { name: `Source: ${reference.apa} (opens in a new tab)` })
    expect(link).toHaveTextContent('Source')
  })

  it('compact without a reference has no link', () => {
    render(<CoachCard compact finding={finding('hint')} />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})

describe('Button', () => {
  it('renders a button with the 48px class and variant class', () => {
    render(<Button variant="primary">Go</Button>)
    const b = screen.getByRole('button', { name: 'Go' })
    expect(b.className).toMatch(/btn/)
    expect(b.className).toMatch(/primary/)
  })

  it('renders a plain anchor with as="a"', () => {
    render(
      <Button variant="secondary" as="a" href="#/levels">
        Levels
      </Button>,
    )
    expect(screen.getByRole('link', { name: 'Levels' })).toHaveAttribute('href', '#/levels')
  })

  it('stays focusable when disabled, keeps aria-describedby and ignores clicks', () => {
    const onClick = vi.fn()
    render(
      <>
        <Button variant="primary" disabled describedBy="why" onClick={onClick}>
          Add
        </Button>
        <p id="why">Fix the story first</p>
      </>,
    )
    const b = screen.getByRole('button', { name: 'Add' })
    expect(b).toHaveAttribute('aria-disabled', 'true')
    expect(b).not.toBeDisabled()
    expect(b.className).toMatch(/disabled/) // distinct disabled style, not a faded one
    expect(b).toHaveAttribute('aria-describedby', 'why')
    b.focus()
    expect(b).toHaveFocus()
    fireEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('a disabled anchor has no href, but is a focusable link marked aria-disabled, and ignores clicks', () => {
    const onClick = vi.fn()
    render(
      <Button variant="secondary" as="a" href="#/levels" disabled onClick={onClick}>
        Levels
      </Button>,
    )
    const a = screen.getByRole('link', { name: 'Levels' })
    expect(a).not.toHaveAttribute('href')
    expect(a).toHaveAttribute('role', 'link')
    expect(a).toHaveAttribute('tabindex', '0')
    expect(a).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(a)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('an enabled anchor keeps its href and has no extra role or tabindex', () => {
    render(
      <Button variant="secondary" as="a" href="#/levels">
        Levels
      </Button>,
    )
    const a = screen.getByRole('link', { name: 'Levels' })
    expect(a).toHaveAttribute('href', '#/levels')
    expect(a).not.toHaveAttribute('tabindex')
    expect(a).not.toHaveAttribute('aria-disabled')
  })

  it('requires href when as="a" (compile-time)', () => {
    // @ts-expect-error as="a" without href must not type-check
    const missing = <Button variant="secondary" as="a">No href</Button>
    expect(missing).toBeTruthy()
  })

  it('calls onClick when enabled', () => {
    const onClick = vi.fn()
    render(
      <Button variant="primary" onClick={onClick}>
        Go
      </Button>,
    )
    fireEvent.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledOnce()
  })
})

describe('Panel', () => {
  it('renders children in the requested element', () => {
    render(
      <Panel as="section" className="extra">
        hello
      </Panel>,
    )
    const el = screen.getByText('hello')
    expect(el.tagName).toBe('SECTION')
    expect(el.className).toMatch(/panel/)
    expect(el).toHaveClass('extra')
  })
})

describe('LevelTile', () => {
  it.each([
    ['done', 'Level 3, done'],
    ['active', 'Level 3, next'],
    ['locked', 'Level 3, locked'],
  ] as const)('labels %s tile', (state, label) => {
    render(<LevelTile n={3} state={state} />)
    const t = screen.getByLabelText(label)
    expect(t).toHaveTextContent('3')
  })

  it('applies the sm size class', () => {
    render(<LevelTile n={1} state="done" size="sm" />)
    expect(screen.getByLabelText('Level 1, done').className).toMatch(/sm/)
  })
})
