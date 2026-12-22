import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCopy } from './useCopy'

function Probe() {
  const { status, copiedKey, copy, clear } = useCopy()
  return (
    <div>
      <button onClick={() => void copy('k', 'text', 'Done.')}>go</button>
      <button onClick={clear}>clear</button>
      <p data-testid="s">{status}</p>
      <p data-testid="k">{copiedKey ?? ''}</p>
    </div>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useCopy', () => {
  it('clears its timers on unmount', async () => {
    const { unmount } = render(<Probe />)
    await act(async () => { fireEvent.click(screen.getByText('go')) })
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('clear removes the message and cancels a pending one', async () => {
    render(<Probe />)
    await act(async () => { fireEvent.click(screen.getByText('go')) })
    fireEvent.click(screen.getByText('clear'))
    await act(async () => { await vi.advanceTimersByTimeAsync(100) })
    expect(screen.getByTestId('s')).toHaveTextContent('')
  })
})
