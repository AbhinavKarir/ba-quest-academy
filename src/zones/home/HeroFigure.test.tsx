import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const figure = vi.hoisted(() => ({ update: vi.fn(), destroy: vi.fn() }))
const hub = vi.hoisted(() => vi.fn((_el: HTMLElement, _opts?: { play?: boolean; theme?: string }) => figure))
vi.mock('@lucasmarkes/hairline', () => ({ hub }))

import { AUTOPLAY_MS, HeroFigure } from './HeroFigure'

let listeners: Array<() => void> = []
let reduce = false

function stubMatchMedia(initial: boolean) {
  reduce = initial
  listeners = []
  vi.stubGlobal('matchMedia', (q: string) => ({
    get matches() {
      return q === '(prefers-reduced-motion: reduce)' ? reduce : false
    },
    media: q,
    addEventListener: (_: string, fn: () => void) => listeners.push(fn),
    removeEventListener: (_: string, fn: () => void) => {
      listeners = listeners.filter((l) => l !== fn)
    },
  }))
  window.matchMedia = globalThis.matchMedia
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  hub.mockClear()
  figure.update.mockClear()
  figure.destroy.mockClear()
})

describe('HeroFigure', () => {
  it('is still (class set, not playing) under prefers-reduced-motion', () => {
    stubMatchMedia(true)
    render(<HeroFigure />)
    expect(screen.getByTestId('hero-figure').className).toMatch(/still/)
    expect(hub.mock.calls.at(-1)?.[1]?.play).toBe(false)
  })

  it('plays and has no still class otherwise', () => {
    stubMatchMedia(false)
    render(<HeroFigure />)
    expect(screen.getByTestId('hero-figure').className).not.toMatch(/still/)
    expect(hub.mock.calls.at(-1)?.[1]?.play).toBe(true)
  })

  it('mounts the hub on its own div, hidden from assistive tech, with the light theme', () => {
    stubMatchMedia(false)
    render(<HeroFigure />)
    const el = screen.getByTestId('hero-figure')
    expect(el).toHaveAttribute('aria-hidden', 'true')
    expect(hub.mock.calls[0][0]).toBe(el)
    expect(hub.mock.calls[0][1]?.theme).toBe('light')
  })

  it('updates play when the reduced-motion setting changes, without remounting', () => {
    stubMatchMedia(false)
    render(<HeroFigure />)
    expect(hub).toHaveBeenCalledTimes(1)
    reduce = true
    act(() => listeners.forEach((l) => l()))
    expect(figure.update).toHaveBeenLastCalledWith(expect.objectContaining({ play: false }))
    expect(hub).toHaveBeenCalledTimes(1)
  })

  it('destroys the figure on unmount', () => {
    stubMatchMedia(false)
    const { unmount } = render(<HeroFigure />)
    expect(figure.destroy).not.toHaveBeenCalled()
    unmount()
    expect(figure.destroy).toHaveBeenCalledTimes(1)
  })
})

describe('HeroFigure: autoplay stops at 3 s so motion ends by about 4.6 s, with a control (WCAG 2.2.2)', () => {
  it('plays on its own, then stops at 3 s (it eases to rest for about 1.5 s, so it is still by about 4.6 s)', () => {
    vi.useFakeTimers()
    stubMatchMedia(false)
    render(<HeroFigure />)
    expect(AUTOPLAY_MS).toBeLessThanOrEqual(3000)
    expect(hub.mock.calls.at(-1)?.[1]?.play).toBe(true)
    act(() => vi.advanceTimersByTime(AUTOPLAY_MS - 1))
    expect(figure.update).not.toHaveBeenCalledWith(expect.objectContaining({ play: false }))
    act(() => vi.advanceTimersByTime(1))
    expect(figure.update).toHaveBeenLastCalledWith(expect.objectContaining({ play: false }))
    expect(figure.destroy).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Play animation' })).toBeInTheDocument()
  })

  it('has a visible Pause button that stops it at once, and Play starts it again', () => {
    vi.useFakeTimers()
    stubMatchMedia(false)
    render(<HeroFigure />)
    const pause = screen.getByRole('button', { name: 'Pause animation' })
    expect(pause).not.toHaveAttribute('aria-pressed')
    fireEvent.click(pause)
    expect(figure.update).toHaveBeenLastCalledWith(expect.objectContaining({ play: false }))
    fireEvent.click(screen.getByRole('button', { name: 'Play animation' }))
    expect(figure.update).toHaveBeenLastCalledWith(expect.objectContaining({ play: true }))
    expect(screen.getByRole('button', { name: 'Pause animation' })).toBeInTheDocument()
  })

  it('once the visitor presses Play, it keeps playing until they pause it', () => {
    vi.useFakeTimers()
    stubMatchMedia(false)
    render(<HeroFigure />)
    act(() => vi.advanceTimersByTime(AUTOPLAY_MS))
    fireEvent.click(screen.getByRole('button', { name: 'Play animation' }))
    figure.update.mockClear()
    act(() => vi.advanceTimersByTime(20000))
    expect(figure.update).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Pause animation' })).toBeInTheDocument()
  })

  it('pausing early cancels the 3 s stop', () => {
    vi.useFakeTimers()
    stubMatchMedia(false)
    render(<HeroFigure />)
    fireEvent.click(screen.getByRole('button', { name: 'Pause animation' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play animation' }))
    figure.update.mockClear()
    act(() => vi.advanceTimersByTime(6000))
    expect(figure.update).not.toHaveBeenCalled()
  })

  it('the control is a quiet text button, not a hero-sized one (round 1)', () => {
    stubMatchMedia(false)
    render(<HeroFigure />)
    const btn = screen.getByRole('button', { name: 'Pause animation' })
    expect(btn.className).toMatch(/motionToggle/)
    expect(btn.className).not.toMatch(/btn|primary/)
    expect(btn).toHaveTextContent(/^Pause animation$/)
    expect(btn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('shows no control under reduced motion, where nothing moves', () => {
    stubMatchMedia(true)
    render(<HeroFigure />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
