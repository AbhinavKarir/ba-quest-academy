/// <reference types="node" />
import { existsSync, statSync } from 'node:fs'
import { useEffect } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetProgressMemoryForTests, loadProgress } from '../progress/store'
import { SoundProvider } from '../sound/SoundProvider'
import { useSound } from '../sound/sound'
import { checkStory } from '../coach/checkStory'
import { Home } from '../zones/home/Home'
import { CHAPTERS, clock } from '../zones/site/chapters'
import { Guide } from '../zones/site/Guide'
import { SiteVideo } from './SiteVideo'

class FakeAudio {
  static music: FakeAudio | null = null
  volume = 1
  loop = false
  playing = false
  play = vi.fn(() => {
    this.playing = true
    return Promise.resolve()
  })
  pause = vi.fn(() => {
    this.playing = false
  })
  constructor(src: string) {
    if (src.includes('ambient')) FakeAudio.music = this
  }
}
const flush = () => act(async () => { await Promise.resolve() })
let sound: ReturnType<typeof useSound>
function Probe() {
  const api = useSound()
  useEffect(() => { sound = api })
  return null
}
const ui = (video = true) => (
  <SoundProvider>
    <Probe />
    {video && <SiteVideo name="trailer" label="Trailer" />}
  </SoundProvider>
)

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  FakeAudio.music = null
  vi.stubGlobal('Audio', FakeAudio)
})
afterEach(() => vi.unstubAllGlobals())

describe('SiteVideo', () => {
  it('waits for the visitor: controls, no autoplay, nothing downloaded early', () => {
    render(ui())
    const v = screen.getByLabelText('Trailer') as HTMLVideoElement
    expect(v).toHaveAttribute('controls')
    expect(v).not.toHaveAttribute('autoplay')
    expect(v).toHaveAttribute('preload', 'none')
    expect(v).toHaveAttribute('playsinline')
  })

  it('the music stops while it plays and comes back after, without changing the saved choice', async () => {
    render(ui())
    const v = screen.getByLabelText('Trailer')
    fireEvent.click(document.body)
    await flush()
    expect(FakeAudio.music?.playing).toBe(true)
    fireEvent.play(v)
    expect(FakeAudio.music?.playing).toBe(false)
    fireEvent.click(document.body) // another click does not restart it
    await flush()
    expect(FakeAudio.music?.playing).toBe(false)
    expect(loadProgress().sound.on).toBe(true)
    fireEvent.pause(v)
    expect(FakeAudio.music?.playing).toBe(true)
    fireEvent.play(v)
    fireEvent.pause(v)
    fireEvent.ended(v) // browsers send both at the end
    expect(FakeAudio.music?.playing).toBe(true)
  })

  it('a first click on the video itself does not leave the music running under it', async () => {
    render(ui())
    const v = screen.getByLabelText('Trailer')
    fireEvent.click(v)
    fireEvent.play(v)
    await flush()
    expect(FakeAudio.music?.playing ?? false).toBe(false)
    fireEvent.pause(v)
    await flush()
    expect(FakeAudio.music?.playing).toBe(true)
  })

  it('a large button starts it from the picture, hands focus to the video and goes away', () => {
    render(ui())
    const v = screen.getByLabelText('Trailer') as HTMLVideoElement
    const play = vi.spyOn(v, 'play').mockImplementation(() => {
      fireEvent.play(v)
      return Promise.resolve()
    })
    const focus = vi.spyOn(v, 'focus')
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Trailer' }))
    expect(play).toHaveBeenCalledOnce()
    expect(focus).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Play video: Trailer' })).toBeNull()
    fireEvent.pause(v)
    expect(screen.queryByRole('button', { name: 'Play video: Trailer' })).toBeNull()
  })

  it('leaving the page in the middle gives the music back', async () => {
    const { rerender } = render(ui())
    fireEvent.click(document.body)
    await flush()
    fireEvent.play(screen.getByLabelText('Trailer'))
    expect(FakeAudio.music?.playing).toBe(false)
    rerender(ui(false))
    expect(FakeAudio.music?.playing).toBe(true)
  })

  it('music that is switched off stays off', async () => {
    render(ui())
    act(() => sound.setOn(false))
    const v = screen.getByLabelText('Trailer')
    fireEvent.play(v)
    fireEvent.pause(v)
    await flush()
    expect(FakeAudio.music?.playing ?? false).toBe(false)
  })
})

describe('where the videos are', () => {
  const at = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>)

  it('the home page has the trailer, says what it shows, and links to the guide', () => {
    at(<Home />)
    const v = screen.getByLabelText('BA Quest Academy trailer')
    const text = document.getElementById(v.getAttribute('aria-describedby')!)
    expect(text).toHaveTextContent(/walks through all seven levels/)
    expect(screen.getByRole('link', { name: 'Read it step by step' })).toHaveAttribute('href', '/guide')
  })

  it('the home page explains a user story first, and every video has its description below it', () => {
    const { container } = at(<Home />)
    const videos = [...container.querySelectorAll('video')]
    expect(videos.map((v) => v.getAttribute('aria-label'))).toEqual([
      'What is a user story?',
      'BA Quest Academy trailer',
      'How to use BA Quest Academy',
    ])
    for (const v of videos) {
      const text = document.getElementById(v.getAttribute('aria-describedby')!)!
      expect(text.textContent!.length).toBeGreaterThan(80)
      expect(v.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    const parts = [...container.querySelectorAll('dd')].map((d) => d.textContent)
    expect(checkStory(parts.join(' ')).filter((f) => f.severity !== 'hint')).toEqual([])
  })

  it('the guide writes out every chapter, and each button plays from its place', () => {
    at(<Guide />)
    const v = screen.getByLabelText('How to use BA Quest Academy') as HTMLVideoElement
    const play = vi.spyOn(v, 'play').mockResolvedValue()
    for (const c of CHAPTERS) {
      expect(screen.getByRole('heading', { level: 3, name: c.title })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: `Watch from ${clock(c.at)}: ${c.title}` }))
      expect(v.currentTime).toBe(c.at)
    }
    expect(play).toHaveBeenCalledTimes(CHAPTERS.length)
    expect(CHAPTERS.map((c) => c.at)).toEqual([...CHAPTERS].map((c) => c.at).sort((a, b) => a - b))
  })

  it.each(['user-story', 'trailer', 'how-to-use'])('%s: the files exist and are small enough for a phone', (name) => {
    expect(existsSync(`public/videos/${name}.jpg`)).toBe(true)
    expect(statSync(`public/videos/${name}.mp4`).size).toBeLessThan(20 * 1024 * 1024)
    expect(statSync(`public/videos/${name}.jpg`).size).toBeLessThan(150 * 1024)
  })
})
