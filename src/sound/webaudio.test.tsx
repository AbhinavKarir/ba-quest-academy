import { act, fireEvent, render, screen } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SoundProvider } from './SoundProvider'
import { createEngine, LOOP_END, LOOP_START, useSound } from './sound'

/** Like a real context: it reports 'running' only some time after resume() is called. */
class FakeContext {
  static last: FakeContext
  state = 'suspended'
  currentTime = 0
  destination = {}
  ramps: number[] = []
  source = { buffer: null, loop: false, loopStart: 0, loopEnd: 0, connect: vi.fn(), start: vi.fn() }
  gain = {
    value: 0,
    cancelScheduledValues: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: (v: number) => void this.ramps.push(v),
  }
  constructor() {
    FakeContext.last = this
  }
  createGain() {
    return { gain: this.gain, connect: vi.fn() }
  }
  createBufferSource() {
    return this.source
  }
  decodeAudioData() {
    return Promise.resolve({ duration: 65 })
  }
  resume() {
    return new Promise<void>((done) =>
      setTimeout(() => {
        this.state = 'running'
        done()
      }, 20),
    )
  }
  suspend() {
    this.state = 'suspended'
    return Promise.resolve()
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('gapless music', () => {
  beforeEach(() => {
    vi.stubGlobal('AudioContext', FakeContext)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(new ArrayBuffer(8)))))
  })

  it('loops between the two overlap points and fades in', async () => {
    const engine = createEngine()
    expect(await engine.startAmbient(0.4)).toBe(true)
    const c = FakeContext.last
    expect(c.source).toMatchObject({ loop: true, loopStart: LOOP_START, loopEnd: LOOP_END })
    expect(c.ramps).toEqual([0.4])
  })

  it('fades in again after a stop, without downloading again', async () => {
    const engine = createEngine()
    await engine.startAmbient(0.4)
    engine.stopAmbient()
    expect(FakeContext.last.gain.value).toBe(0)
    expect(await engine.startAmbient(0.4)).toBe(true)
    expect(FakeContext.last.ramps).toEqual([0.4, 0.4])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('stays stopped when it is switched off while still starting', async () => {
    const engine = createEngine()
    const starting = engine.startAmbient(0.4)
    engine.stopAmbient()
    await starting
    expect(FakeContext.last.ramps).toEqual([])
    expect(FakeContext.last.state).toBe('suspended')
  })

  it('a missing file is silent and can be retried', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 404 }))))
    const engine = createEngine()
    expect(await engine.startAmbient(0.4)).toBe(false)
    await engine.startAmbient(0.4)
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

it('a button that its own press disables still ticks', () => {
  localStorage.clear()
  const made: string[] = []
  vi.stubGlobal(
    'Audio',
    class {
      volume = 1
      constructor(src: string) {
        made.push(src)
      }
      play() {
        return Promise.resolve()
      }
      pause() {}
    },
  )
  function Page() {
    const [off, setOff] = useState(false)
    const { setMusicOn } = useSound()
    useEffect(() => setMusicOn(false), [setMusicOn])
    return (
      <button data-click-sound aria-disabled={off || undefined} onClick={() => flushSync(() => setOff(true))}>
        go
      </button>
    )
  }
  render(
    <SoundProvider>
      <Page />
    </SoundProvider>,
  )
  act(() => void fireEvent.click(screen.getByText('go')))
  expect(made.filter((s) => s.endsWith('click.mp3'))).toHaveLength(1)
})
