import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { SoundProvider } from '../sound/SoundProvider'
import { Shell } from './Shell'

function setup() {
  render(
    <SoundProvider>
      <MemoryRouter initialEntries={['/levels']}>
        <Shell>body</Shell>
      </MemoryRouter>
    </SoundProvider>,
  )
  return {
    menu: screen.getByRole('button', { name: 'Menu' }),
    sound: screen.getByRole('button', { name: 'Sound settings' }),
  }
}

describe('only one header panel is open at a time', () => {
  it('opening Sound closes the phone menu (click)', () => {
    const { menu, sound } = setup()
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(sound)
    expect(sound).toHaveAttribute('aria-expanded', 'true')
    expect(menu).toHaveAttribute('aria-expanded', 'false')
  })

  it('opening the phone menu closes Sound (click)', () => {
    const { menu, sound } = setup()
    fireEvent.click(sound)
    expect(sound).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    expect(sound).toHaveAttribute('aria-expanded', 'false')
  })

  it('works from the keyboard too (Enter on a button fires its click)', () => {
    const { menu, sound } = setup()
    menu.focus()
    fireEvent.keyDown(menu, { key: 'Enter' })
    fireEvent.click(menu) // browsers turn Enter on a button into a click
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    sound.focus()
    fireEvent.keyDown(sound, { key: 'Enter' })
    fireEvent.click(sound)
    expect(sound).toHaveAttribute('aria-expanded', 'true')
    expect(menu).toHaveAttribute('aria-expanded', 'false')
  })

  it('closing one panel does not touch the other', () => {
    const { menu, sound } = setup()
    fireEvent.click(menu)
    fireEvent.click(menu)
    expect(sound).toHaveAttribute('aria-expanded', 'false')
  })
})
