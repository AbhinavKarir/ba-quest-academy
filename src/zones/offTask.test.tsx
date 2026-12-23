import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadCases } from '../content/cases'
import { loadChallenges } from '../content/challenges'
import { loadLevels } from '../content/levels'
import { loadProgress } from '../progress/store'
import { CaseStudy } from './cases/CaseStudy'
import { ChallengePage } from './challenges/ChallengePage'
import { TaskStep } from './levels/TaskStep'

/** A story with the right shape that answers none of the tasks. Every writing screen has to stop it. */
const NONSENSE = 'As a banana, I want to fly to the moon, so that I can eat cheese.'
const NONSENSE_CRITERIA = 'Given the moon is full, When the cow jumps, Then the dish runs away with the spoon.'

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/challenges/:id" element={<ChallengePage />} />
        <Route path="/cases/:id" element={<CaseStudy />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('a well-shaped story about something else does not pass', () => {
  it.each(loadLevels().flatMap((l) => l.tasks.map((t) => [t.id, t] as const)))('lesson task %s', (_id, task) => {
    let passed = 0
    render(
      <TaskStep
        task={task}
        draft={{ story: NONSENSE, criteria: NONSENSE_CRITERIA }}
        onDraft={() => {}}
        done={false}
        onPass={() => {
          passed++
          throw new Error('should not pass')
        }}
        refs={[]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    expect(passed).toBe(0)
    expect(screen.getAllByText('Fits the task').length).toBeGreaterThan(0)
  })

  it.each(loadChallenges().filter((c) => c.kind === 'fix').map((c) => c.id))('fix challenge %s', (id) => {
    at(`/challenges/${id}`)
    fireEvent.change(screen.getByLabelText('Your story'), { target: { value: NONSENSE } })
    fireEvent.click(screen.getByRole('button', { name: 'Check my story' }))
    expect(screen.getByText('Fits the task')).toBeInTheDocument()
    expect(screen.queryByText('Challenge passed.')).toBeNull()
    expect(loadProgress().xp).toBe(0)
  })

  it.each(loadCases().map((c) => c.id))('case study %s', (id) => {
    at(`/cases/${id}`)
    document.querySelectorAll('textarea').forEach((box, i) => {
      const n = Math.floor(i / 2)
      const story = NONSENSE.replace('cheese', ['cheese', 'jam', 'toast'][n])
      fireEvent.change(box, { target: { value: i % 2 === 0 ? story : NONSENSE_CRITERIA } })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Check my stories' }))
    expect(screen.queryByText('Case passed.')).toBeNull()
    expect(screen.getAllByText('Fits the task').length).toBeGreaterThan(0)
    expect(loadProgress().xp).toBe(0)
  })
})
