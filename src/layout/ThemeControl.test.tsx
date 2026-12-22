import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { THEME_KEY } from '../theme/theme'
import { Shell } from './Shell'

const root = document.documentElement

function renderShell() {
  return render(
    <MemoryRouter>
      <Shell>content</Shell>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  root.removeAttribute('data-theme')
})

describe('the Appearance control in the footer', () => {
  it('is a fieldset group named by its legend, with System, Light and Dark, System chosen by default', () => {
    renderShell()
    const footer = screen.getByRole('contentinfo')
    const group = within(footer).getByRole('group', { name: 'Appearance' })
    expect(group.tagName).toBe('FIELDSET')
    expect(group).not.toHaveAttribute('role')
    expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('name'))).toEqual(['appearance', 'appearance', 'appearance'])
    const radios = within(group).getAllByRole('radio')
    expect(radios.map((r) => r.getAttribute('aria-label') ?? r.closest('label')?.textContent)).toEqual([
      'System',
      'Light',
      'Dark',
    ])
    expect(within(group).getByRole('radio', { name: 'System' })).toBeChecked()
    expect(root.hasAttribute('data-theme')).toBe(false)
  })

  it('switches the theme and remembers the choice', () => {
    renderShell()
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(root.dataset.theme).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }))
    expect(root.dataset.theme).toBe('light')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
    fireEvent.click(screen.getByRole('radio', { name: 'System' }))
    expect(root.hasAttribute('data-theme')).toBe(false)
    expect(localStorage.getItem(THEME_KEY)).toBe('system')
  })

  it('starts from the stored choice', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    renderShell()
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(root.dataset.theme).toBe('dark')
  })

  it('follows a choice made in another tab (the storage event)', () => {
    renderShell()
    const tell = (key: string | null, newValue: string | null) =>
      act(() => {
        window.dispatchEvent(new StorageEvent('storage', { key, newValue }))
      })
    tell(THEME_KEY, 'dark')
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(root.dataset.theme).toBe('dark')
    tell('bqa.progress.v1', 'light')
    expect(root.dataset.theme).toBe('dark')
    tell(THEME_KEY, 'nonsense')
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
    expect(root.hasAttribute('data-theme')).toBe(false)
    tell(THEME_KEY, 'light')
    expect(root.dataset.theme).toBe('light')
    tell(null, null) // localStorage.clear() in another tab
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
  })
})
