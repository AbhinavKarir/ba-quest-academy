import { useState } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UnlockDialog } from './UnlockDialog'

const level = { n: 3, name: 'The Why' }
const finished = { name: 'The Who' }

function mockReduced(reduced: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: reduced, addEventListener() {}, removeEventListener() {} })),
  )
}

afterEach(() => vi.unstubAllGlobals())

function setup(extra: Partial<Parameters<typeof UnlockDialog>[0]> = {}) {
  const onStart = vi.fn()
  const onClose = vi.fn()
  const view = render(
    <UnlockDialog open level={level} finished={finished} xp={60} onStart={onStart} onClose={onClose} {...extra} />,
  )
  return { onStart, onClose, view }
}

describe('UnlockDialog', () => {
  it('is a labelled dialog with the unlock copy', () => {
    setup()
    const dialog = screen.getByRole('dialog')
    const heading = screen.getByRole('heading', { name: 'Level 3 unlocked' })
    expect(dialog).toHaveAttribute('aria-labelledby', heading.id)
    // The heading already says it: no separate "Level unlocked" eyebrow.
    expect(screen.queryByText('Level unlocked')).not.toBeInTheDocument()
    expect(screen.getByText('You finished The Who with 60 XP. Next up: The Why.')).toBeInTheDocument()
  })

  it('renders nothing visible when closed', () => {
    render(<UnlockDialog open={false} level={level} finished={finished} xp={60} onStart={vi.fn()} onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows seven tiles: done before, active at n, locked after', () => {
    setup()
    const states = [1, 2, 3, 4, 5, 6, 7].map((n) => screen.getByRole('img', { name: new RegExp(`^Level ${n},`) }).getAttribute('aria-label'))
    expect(states).toEqual([
      'Level 1, done',
      'Level 2, done',
      'Level 3, next',
      'Level 4, locked',
      'Level 5, locked',
      'Level 6, locked',
      'Level 7, locked',
    ])
  })

  it('shows the badge only when given, with an SVG check', () => {
    const first = setup()
    expect(screen.queryByText(/Badge earned/)).not.toBeInTheDocument()
    first.view.unmount()
    setup({ badge: { name: 'Clean reason', reason: 'Every story had a clear so that.' } })
    expect(screen.getByText('Badge earned: Clean reason')).toBeInTheDocument()
    expect(screen.getByText('Every story had a clear so that.')).toBeInTheDocument()
    const svg = document.querySelector('dialog svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
  })

  it('calls onStart and onClose from the buttons', () => {
    const { onStart, onClose } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Start Level 3' }))
    expect(onStart).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Back to levels' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Escape calls onClose; a backdrop click does not', () => {
    const { onClose } = setup()
    const dialog = screen.getByRole('dialog')
    fireEvent.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('also routes the native cancel event to onClose', () => {
    const { onClose } = setup()
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('moves focus into the dialog on open and back to the opener on close', () => {
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Open it</button>
          <UnlockDialog open={open} level={level} finished={finished} xp={60} onStart={() => {}} onClose={() => setOpen(false)} />
        </>
      )
    }
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open it' })
    opener.focus()
    fireEvent.click(opener)
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    fireEvent.click(screen.getByRole('button', { name: 'Back to levels' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('traps Tab inside the dialog', () => {
    setup()
    const start = screen.getByRole('button', { name: 'Start Level 3' })
    const back = screen.getByRole('button', { name: 'Back to levels' })
    back.focus()
    fireEvent.keyDown(back, { key: 'Tab' })
    expect(start).toHaveFocus()
    fireEvent.keyDown(start, { key: 'Tab', shiftKey: true })
    expect(back).toHaveFocus()
  })

  it('pops the new tile in normally, with no animation class under reduced motion', () => {
    mockReduced(false)
    const first = setup()
    expect(screen.getByRole('img', { name: 'Level 3, next' }).parentElement?.className).toMatch(/pop/)
    first.view.unmount()
    mockReduced(true)
    setup()
    expect(screen.getByRole('img', { name: 'Level 3, next' }).parentElement?.className ?? '').not.toMatch(/pop/)
  })
})
