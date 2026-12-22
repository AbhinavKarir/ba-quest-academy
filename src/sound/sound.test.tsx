import { existsSync } from 'node:fs'
import { useEffect } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Nav } from '../layout/Nav'
import { __resetProgressMemoryForTests, defaultProgress, loadProgress, PROGRESS_KEY } from '../progress/store'
import { SoundProvider } from './SoundProvider'
import { useSound } from './sound'
import { DEFAULT_SOUND } from '../progress/store'

/** A visitor who turned sound off on an earlier visit. */
function saveOff() {
  localStorage.setItem(
    PROGRESS_KEY,
    JSON.stringify({ ...defaultProgress(), sound: { ...DEFAULT_SOUND, on: false } }),
  )
}

class FakeAudio {
  static instances: FakeAudio[] = []
  src: string
  volume = 1
  loop = false
  preload = ''
  play = vi.fn(() => Promise.resolve())
  pause = vi.fn()
  constructor(src?: string) {
    this.src = src ?? ''
    FakeAudio.instances.push(this)
  }
}

let ctrl: ReturnType<typeof useSound>
function Probe() {
  const api = useSound()
  useEffect(() => {
    ctrl = api
  })
  return null
}
function renderSound() {
  return render(
    <SoundProvider>
      <Probe />
    </SoundProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  FakeAudio.instances = []
  vi.stubGlobal('Audio', FakeAudio)
})
afterEach(() => vi.unstubAllGlobals())

describe('sound state', () => {
  it('is on for a new visitor, but requests nothing before their first click or key press', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    renderSound()
    expect(ctrl).toMatchObject({ on: true, musicOn: true, effectsOn: true, music: 0.4, effects: 0.6 })
    expect(FakeAudio.instances).toHaveLength(0)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a saved off choice stays off and constructs no Audio or fetch', () => {
    saveOff()
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    renderSound()
    expect(ctrl.on).toBe(false)
    act(() => {
      window.dispatchEvent(new Event('click'))
    })
    act(() => ctrl.play('correct'))
    expect(FakeAudio.instances).toHaveLength(0)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('turning on starts looped ambient at the music volume from the base URL', () => {
    saveOff()
    renderSound()
    act(() => ctrl.setOn(true))
    expect(FakeAudio.instances).toHaveLength(1)
    const a = FakeAudio.instances[0]
    expect(a.src).toBe(`${import.meta.env.BASE_URL}sounds/ambient.mp3`)
    expect(a.loop).toBe(true)
    expect(a.volume).toBe(0.4)
    expect(a.play).toHaveBeenCalledTimes(1)
  })

  it('play() does nothing while off and constructs one cached Audio per effect while on', () => {
    saveOff()
    renderSound()
    act(() => ctrl.play('badge'))
    expect(FakeAudio.instances).toHaveLength(0)
    act(() => ctrl.setOn(true))
    act(() => ctrl.play('badge'))
    act(() => ctrl.play('badge'))
    const badge = FakeAudio.instances.filter((a) => a.src.endsWith('sounds/badge.mp3'))
    expect(badge).toHaveLength(1)
    expect(badge[0].volume).toBe(0.6)
    expect(badge[0].play).toHaveBeenCalledTimes(2)
  })

  it('volume changes apply immediately to existing audio', () => {
    saveOff()
    renderSound()
    act(() => ctrl.setOn(true))
    act(() => ctrl.play('hint'))
    act(() => ctrl.setMusic(0.1))
    act(() => ctrl.setEffects(0.9))
    const ambient = FakeAudio.instances.find((a) => a.src.endsWith('ambient.mp3'))!
    const hint = FakeAudio.instances.find((a) => a.src.endsWith('hint.mp3'))!
    expect(ambient.volume).toBe(0.1)
    expect(hint.volume).toBe(0.9)
  })

  it('turning off pauses ambient and later play() does nothing', () => {
    saveOff()
    renderSound()
    act(() => ctrl.setOn(true))
    const ambient = FakeAudio.instances[0]
    act(() => ctrl.setOn(false))
    expect(ambient.pause).toHaveBeenCalled()
    const before = FakeAudio.instances.length
    act(() => ctrl.play('correct'))
    expect(FakeAudio.instances).toHaveLength(before)
  })

  it('swallows rejected play() promises and constructor failures', async () => {
    class Rejecting extends FakeAudio {
      play = vi.fn(() => Promise.reject(new Error('NotAllowed')))
    }
    vi.stubGlobal('Audio', Rejecting)
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    renderSound()
    act(() => ctrl.setOn(true))
    act(() => ctrl.play('correct'))
    await new Promise((r) => setTimeout(r, 0))
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
    vi.stubGlobal('Audio', function Boom() {
      throw new Error('no audio')
    })
    expect(() => act(() => ctrl.play('unlock'))).not.toThrow()
  })

  it('persists the choice in the progress store under the existing key', () => {
    renderSound()
    act(() => ctrl.setOn(true))
    act(() => ctrl.setMusic(0.25))
    expect(loadProgress().sound).toEqual({ ...DEFAULT_SOUND, music: 0.25 })
    expect(Object.keys(localStorage)).toEqual([PROGRESS_KEY])
  })

  it('old saved progress without sound loads with the default', () => {
    const { sound: _sound, ...old } = defaultProgress()
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(old))
    expect(loadProgress().sound).toEqual(DEFAULT_SOUND)
  })

  it('a save from before the separate switches gets the default: there was no sound to turn off then', () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ ...defaultProgress(), xp: 20, sound: { on: false, music: 0.3, effects: 0.6 } }),
    )
    expect(loadProgress().sound).toEqual({ ...DEFAULT_SOUND, music: 0.3 })
    expect(loadProgress().xp).toBe(20)
  })

  it('clamps saved volumes to 0-1', () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ ...defaultProgress(), sound: { on: true, music: 7, effects: -2 } }),
    )
    expect(loadProgress().sound).toEqual({ ...DEFAULT_SOUND, music: 1, effects: 0 })
  })
})

describe('restoring a saved ON choice', () => {
  beforeEach(() => {
    const p = defaultProgress()
    p.sound.on = true
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p))
  })

  it('constructs and plays nothing until the first click, then starts ambient once', async () => {
    renderSound()
    expect(ctrl.on).toBe(true)
    expect(FakeAudio.instances).toHaveLength(0)
    await act(async () => {
      window.dispatchEvent(new Event('click'))
    })
    expect(FakeAudio.instances).toHaveLength(1)
    expect(FakeAudio.instances[0].play).toHaveBeenCalledTimes(1)
    await act(async () => {
      window.dispatchEvent(new Event('click'))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    })
    expect(FakeAudio.instances).toHaveLength(1)
    expect(FakeAudio.instances[0].play).toHaveBeenCalledTimes(1)
  })

  it('a bare pointerdown does not unlock (browsers only honour click and keydown for audio)', () => {
    renderSound()
    act(() => {
      window.dispatchEvent(new Event('pointerdown'))
    })
    expect(FakeAudio.instances).toHaveLength(0)
  })

  it('keydown also unlocks', async () => {
    renderSound()
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    })
    expect(FakeAudio.instances).toHaveLength(1)
  })

  it('re-arms when play() is rejected, and starts on the next gesture when it resolves', async () => {
    const plays = [() => Promise.reject(new Error('NotAllowedError')), () => Promise.resolve()]
    class RejectingAudio extends FakeAudio {
      play = vi.fn(() => (plays.shift() ?? (() => Promise.resolve()))())
    }
    vi.stubGlobal('Audio', RejectingAudio)
    renderSound()
    await act(async () => {
      window.dispatchEvent(new Event('click'))
    })
    expect(FakeAudio.instances).toHaveLength(1)
    expect(FakeAudio.instances[0].play).toHaveBeenCalledTimes(1)
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    })
    expect(FakeAudio.instances[0].play).toHaveBeenCalledTimes(2)
    // Now it has started: later gestures do nothing more.
    await act(async () => {
      window.dispatchEvent(new Event('click'))
    })
    expect(FakeAudio.instances[0].play).toHaveBeenCalledTimes(2)
  })

  it('turning off before any gesture removes the listener', () => {
    renderSound()
    act(() => ctrl.setOn(false))
    act(() => {
      window.dispatchEvent(new Event('click'))
    })
    expect(FakeAudio.instances).toHaveLength(0)
  })
})

describe('separate switches', () => {
  it('music off keeps the effects, and starts again when switched back on', () => {
    saveOff()
    renderSound()
    act(() => ctrl.setOn(true))
    const ambient = FakeAudio.instances[0]
    act(() => ctrl.setMusicOn(false))
    expect(ambient.pause).toHaveBeenCalledTimes(1)
    act(() => ctrl.play('correct'))
    expect(FakeAudio.instances.some((a) => a.src.endsWith('correct.mp3'))).toBe(true)
    act(() => ctrl.setMusicOn(true))
    expect(ambient.play).toHaveBeenCalledTimes(2)
  })

  it('effects off keeps the music', () => {
    saveOff()
    renderSound()
    act(() => ctrl.setOn(true))
    act(() => ctrl.setEffectsOn(false))
    act(() => ctrl.play('correct'))
    expect(FakeAudio.instances).toHaveLength(1)
    expect(FakeAudio.instances[0].pause).not.toHaveBeenCalled()
  })

  it('with music switched off, a first click starts no music, and turning sound on does not either', () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ ...defaultProgress(), sound: { ...DEFAULT_SOUND, musicOn: false } }),
    )
    renderSound()
    act(() => {
      window.dispatchEvent(new Event('click'))
    })
    act(() => ctrl.setOn(false))
    act(() => ctrl.setOn(true))
    expect(FakeAudio.instances).toHaveLength(0)
  })
})

describe('button tick', () => {
  function renderButton(extra: object = {}) {
    render(
      <SoundProvider>
        <Probe />
        <button {...extra}>go</button>
        <a href="#/toolkit">Toolkit</a>
        <p>plain</p>
      </SoundProvider>,
    )
  }
  const ticks = () => FakeAudio.instances.filter((a) => a.src.endsWith('click.mp3'))

  it.each(['go', 'Toolkit'])('ticks on “%s”, a button or a link', (name) => {
    renderButton()
    fireEvent.click(screen.getByText(name))
    expect(ticks()).toHaveLength(1)
  })

  it('the rest of the page is silent', () => {
    renderButton()
    fireEvent.click(screen.getByText('plain'))
    expect(ticks()).toHaveLength(0)
  })

  it('a disabled button is silent', () => {
    renderButton({ 'aria-disabled': true })
    fireEvent.click(screen.getByText('go'))
    expect(ticks()).toHaveLength(0)
  })

  it('gives way to the result the same press caused', () => {
    renderButton({ onClick: () => ctrl.play('correct') })
    fireEvent.click(screen.getByText('go'))
    expect(ticks()).toHaveLength(0)
  })
})

describe('background tab', () => {
  it('pauses the music while hidden and resumes it after', () => {
    saveOff()
    renderSound()
    act(() => ctrl.setOn(true))
    const a = FakeAudio.instances[0]
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(a.pause).toHaveBeenCalledTimes(1)
    hidden.mockReturnValue(false)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(a.play).toHaveBeenCalledTimes(2)
    hidden.mockRestore()
  })
})

describe('sound files', () => {
  it('has every file the code asks for', () => {
    for (const f of ['ambient', 'correct', 'try-again', 'unlock', 'badge', 'hint', 'click']) {
      expect(existsSync(`public/sounds/${f}.mp3`), f).toBe(true)
    }
  })
})

describe('SoundToggle in the nav', () => {
  beforeEach(saveOff)
  function renderNav() {
    return render(
      <MemoryRouter>
        <SoundProvider>
          <Nav />
        </SoundProvider>
      </MemoryRouter>,
    )
  }
  const trigger = (name: string) => screen.getByRole('button', { name, expanded: false })

  it('one Sound button sits in the bar outside the collapsing list; its name follows the state', () => {
    renderNav()
    const btn = trigger('Sound settings')
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    expect(btn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(document.getElementById('main-nav-list')!.contains(btn)).toBe(false)
    expect(screen.queryByLabelText('Music volume')).toBeNull()
  })

  it('the trigger is named "Sound settings" and describes the state as text', () => {
    renderNav()
    const btn = trigger('Sound settings')
    const desc = () => btn.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent).join(' ')
    expect(desc()).toBe('Sound is off')
    fireEvent.click(btn)
    fireEvent.click(screen.getByRole('button', { name: 'Sound', pressed: false }))
    expect(desc()).toBe('Sound is on')
  })

  it('the popover holds an aria-pressed toggle; sliders (0-100, step 5) appear only while on', () => {
    renderNav()
    fireEvent.click(trigger('Sound settings'))
    const toggle = screen.getByRole('button', { name: 'Sound', pressed: false })
    expect(screen.queryByLabelText('Music volume')).toBeNull()
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Sound', pressed: true })).toBeInTheDocument()
    const music = screen.getByLabelText('Music volume') as HTMLInputElement
    const effects = screen.getByLabelText('Effects volume') as HTMLInputElement
    expect(music).toHaveAttribute('name', 'music') // L1
    expect(effects).toHaveAttribute('name', 'effects')
    for (const el of [music, effects]) {
      expect(el).toHaveAttribute('type', 'range')
      expect(el).toHaveAttribute('min', '0')
      expect(el).toHaveAttribute('max', '100')
      expect(el).toHaveAttribute('step', '5')
    }
    expect(music.value).toBe('40')
    expect(effects.value).toBe('60')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Music' }))
    expect(music).toBeDisabled()
    expect(loadProgress().sound).toMatchObject({ on: true, musicOn: false, effectsOn: true })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Music' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Effects' }))
    expect(loadProgress().sound).toMatchObject({ musicOn: true, effectsOn: false })
    fireEvent.change(music, { target: { value: '15' } })
    expect(loadProgress().sound.music).toBe(0.15)
    fireEvent.click(screen.getByRole('button', { name: 'Sound', pressed: true }))
    expect(screen.queryByLabelText('Music volume')).toBeNull()
  })

  it('the toggle keeps one visible name, "Sound"; aria-pressed and the icon show the state (B9)', () => {
    renderNav()
    fireEvent.click(trigger('Sound settings'))
    const toggle = screen.getByRole('button', { name: 'Sound', pressed: false })
    expect(toggle).toHaveTextContent(/^Sound$/)
    expect(toggle.querySelector('svg')).toHaveAttribute('data-muted', 'true')
    fireEvent.click(toggle)
    expect(toggle).toHaveTextContent(/^Sound$/)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(toggle.querySelector('svg')).toHaveAttribute('data-muted', 'false')
  })

  it('Escape closes the popover and returns focus to the Sound button', () => {
    renderNav()
    const btn = trigger('Sound settings')
    fireEvent.click(btn)
    fireEvent.click(screen.getByRole('button', { name: 'Sound', pressed: false }))
    const music = screen.getByLabelText('Music volume')
    music.focus()
    fireEvent.keyDown(music, { key: 'Escape' })
    expect(screen.queryByLabelText('Music volume')).toBeNull()
    const closed = screen.getByRole('button', { name: 'Sound settings', expanded: false })
    expect(closed).toHaveFocus()
  })

  it('a press outside closes the popover without moving focus to the Sound button', () => {
    render(
      <MemoryRouter>
        <SoundProvider>
          <Nav />
          <button>elsewhere</button>
        </SoundProvider>
      </MemoryRouter>,
    )
    fireEvent.click(trigger('Sound settings'))
    expect(screen.getByRole('group', { name: 'Sound settings' })).toBeInTheDocument()
    const other = screen.getByRole('button', { name: 'elsewhere' })
    other.focus()
    fireEvent.pointerDown(other)
    expect(screen.queryByRole('group', { name: 'Sound settings' })).toBeNull()
    expect(other).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Sound settings', expanded: false })).not.toHaveFocus()
  })

  it('a press inside the popover does not close it', () => {
    renderNav()
    fireEvent.click(trigger('Sound settings'))
    fireEvent.pointerDown(screen.getByRole('group', { name: 'Sound settings' }))
    expect(screen.getByRole('group', { name: 'Sound settings' })).toBeInTheDocument()
  })
})

describe('provider lifecycle', () => {
  it('pauses ambient on unmount', () => {
    saveOff()
    const { unmount } = renderSound()
    act(() => ctrl.setOn(true))
    const ambient = FakeAudio.instances[0]
    ambient.pause.mockClear()
    unmount()
    expect(ambient.pause).toHaveBeenCalled()
  })

  it('with saved ON, a press on the sound control does not start ambient; a later press elsewhere does', () => {
    const p = defaultProgress()
    p.sound.on = true
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p))
    render(
      <SoundProvider>
        <div data-sound-control>
          <button>inside</button>
        </div>
        <button>outside</button>
      </SoundProvider>,
    )
    const music = () => FakeAudio.instances.filter((a) => a.src.endsWith('ambient.mp3'))
    fireEvent.click(screen.getByText('inside'))
    expect(music()).toHaveLength(0)
    fireEvent.click(screen.getByText('outside'))
    expect(music()).toHaveLength(1)
  })
})
