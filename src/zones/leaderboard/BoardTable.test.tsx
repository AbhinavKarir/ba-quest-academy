import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BoardTable } from './BoardTable'

const rows = [
  { rank: 1, nickname: 'Ada Q', class: 'CLASS-A', points: 40 },
  { rank: 1, nickname: 'sam lee', class: null, points: 40 },
]

describe('BoardTable', () => {
  it('has a caption, scoped headers, row headers for nicknames and a text "(you)" marker', () => {
    render(<BoardTable caption="This week, everyone" rows={rows} me="Sam Lee" />)
    const table = screen.getByRole('table', { name: 'This week, everyone' })
    expect(table.querySelector('caption')).toHaveTextContent('This week, everyone')
    for (const h of within(table).getAllByRole('columnheader')) expect(h).toHaveAttribute('scope', 'col')
    const body = within(table).getAllByRole('row').slice(1)
    // Nicknames are unique ignoring case, so the own row matches ignoring case.
    expect(body[1]).toHaveTextContent('sam lee (you)')
    expect(body[0]).not.toHaveTextContent('(you)')
    // No class shows as a word, not an empty cell.
    expect(within(body[1]).getAllByRole('cell')[1]).toHaveTextContent('None')
  })

  it('marks no row when the learner is not on it', () => {
    render(<BoardTable caption="All time, everyone" rows={rows} me={null} />)
    expect(screen.getByRole('table')).not.toHaveTextContent('(you)')
  })
})
