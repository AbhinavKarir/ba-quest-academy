import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { Shell } from './Shell'

const useBoardSync = vi.hoisted(() => vi.fn(() => ({ status: 'off' as const })))
vi.mock('../leaderboard/useBoardSync', () => ({ useBoardSync }))

describe('Shell and the online board', () => {
  it('mounts the board sync once for the whole app', () => {
    render(
      <MemoryRouter>
        <Shell>content</Shell>
      </MemoryRouter>,
    )
    expect(useBoardSync).toHaveBeenCalled()
    // One hook per render of the shell, not one per page.
    expect(useBoardSync.mock.calls.length).toBeLessThanOrEqual(2)
  })
})
