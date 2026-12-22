import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { QuizQuestion } from '../../content/levels'
import { Quiz } from './Quiz'

const questions: QuizQuestion[] = [1, 2, 3].map((n) => ({
  id: `q${n}`,
  prompt: `Prompt ${n}`,
  options: [
    { id: 'a', text: `Q${n} option A` },
    { id: 'b', text: `Q${n} option B` },
    { id: 'c', text: `Q${n} option C` },
  ],
  answer: 'a',
  explain: `Explanation ${n}`,
}))

function pick(n: number, option: 'A' | 'B' | 'C') {
  fireEvent.click(screen.getByLabelText(`Q${n} option ${option}`))
}
const check = () => screen.getByRole('button', { name: 'Check answers' })
/** Fisher-Yates with rand close to 1 keeps every item in place. */
const keep = () => 0.999
/** Returns the values in turn, then the last one forever. */
function sequence(...values: number[]) {
  let i = 0
  return () => values[Math.min(i++, values.length - 1)]
}
const optionTexts = (group: HTMLElement) => within(group).getAllByRole('radio').map((r) => r.closest('label')?.textContent)

describe('Quiz', () => {
  it('renders one radio group per question, in content order, legend = prompt', () => {
    render(<Quiz questions={questions} onPass={() => {}} rand={keep} />)
    const groups = screen.getAllByRole('group')
    expect(groups).toHaveLength(3)
    expect(groups[0]).toHaveAccessibleName(/Prompt 1/)
    expect(groups[2]).toHaveAccessibleName(/Prompt 3/)
    expect(within(groups[0]).getAllByRole('radio')).toHaveLength(3)
    expect(within(groups[0]).getAllByRole('radio')[0]).toHaveAccessibleName('Q1 option A')
  })

  it('shuffles each question\'s options on first render, keeping the questions in author order', () => {
    render(<Quiz questions={questions} onPass={() => {}} rand={() => 0} />)
    const groups = screen.getAllByRole('group')
    expect(groups.map((g) => g.querySelector('legend')?.textContent)).toEqual(['1. Prompt 1', '2. Prompt 2', '3. Prompt 3'])
    // rand=0 turns options [A,B,C] into [B,C,A]
    expect(optionTexts(groups[0])).toEqual(['Q1 option B', 'Q1 option C', 'Q1 option A'])
    expect(optionTexts(groups[2])).toEqual(['Q3 option B', 'Q3 option C', 'Q3 option A'])
  })

  it('a retry reshuffles until at least one question\'s option order differs from the last attempt', () => {
    // First render: 6 calls keep the author order. The first retry candidate (8 calls) is the same
    // order again, so it is rejected; the next one (rand=0) differs.
    render(<Quiz questions={questions} onPass={() => {}} rand={sequence(...Array(14).fill(0.999), 0)} />)
    pick(1, 'B')
    pick(2, 'B')
    pick(3, 'B')
    fireEvent.click(check())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    const groups = screen.getAllByRole('group')
    expect(groups[0]).toHaveAccessibleName(/Prompt 2/)
    expect(optionTexts(groups[0])).toEqual(['Q2 option B', 'Q2 option C', 'Q2 option A'])
  })

  it('stops reshuffling after a bounded number of tries when the order cannot change', () => {
    const rand = vi.fn(keep)
    render(<Quiz questions={questions} onPass={() => {}} rand={rand} />)
    pick(1, 'B')
    pick(2, 'B')
    pick(3, 'B')
    fireEvent.click(check())
    rand.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(rand.mock.calls.length).toBeLessThanOrEqual(8 * 20)
    expect(optionTexts(screen.getAllByRole('group')[0])).toEqual(['Q1 option A', 'Q1 option B', 'Q1 option C'])
  })

  it('disables Check answers, with a description, until all three are answered', () => {
    const onPass = vi.fn()
    render(<Quiz questions={questions} onPass={onPass} />)
    expect(check()).toHaveAttribute('aria-disabled', 'true')
    expect(check()).toHaveAccessibleDescription('Answer all three questions to check.')
    pick(1, 'A')
    pick(2, 'A')
    fireEvent.click(check())
    expect(onPass).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).toBeEmptyDOMElement()
    pick(3, 'A')
    expect(check()).not.toHaveAttribute('aria-disabled')
    expect(screen.queryByText('Answer all three questions to check.')).not.toBeInTheDocument()
  })

  it('passes at 3 of 3', () => {
    const onPass = vi.fn()
    render(<Quiz questions={questions} onPass={onPass} />)
    pick(1, 'A')
    pick(2, 'A')
    pick(3, 'A')
    fireEvent.click(check())
    expect(screen.getByRole('status')).toHaveTextContent('You passed: 3 of 3.')
    expect(onPass).toHaveBeenCalledTimes(1)
  })

  it('passes at exactly 2 of 3, calls onPass once, explains the wrong one, offers no retry', () => {
    const onPass = vi.fn()
    const onFail = vi.fn()
    const { rerender } = render(<Quiz questions={questions} onPass={onPass} onFail={onFail} />)
    pick(1, 'A')
    pick(2, 'A')
    pick(3, 'B')
    fireEvent.click(check())
    expect(screen.getByRole('status')).toHaveTextContent('You passed: 2 of 3.')
    expect(onPass).toHaveBeenCalledTimes(1)
    expect(onFail).not.toHaveBeenCalled()
    expect(screen.getAllByText('Correct.')).toHaveLength(2)
    expect(screen.getByText('Not quite.')).toBeInTheDocument()
    expect(screen.getByText('Explanation 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    rerender(<Quiz questions={questions} onPass={onPass} onFail={onFail} />)
    expect(onPass).toHaveBeenCalledTimes(1)
  })

  it('fails at 1 of 3 with explanations for wrong answers, onFail, and read-only inputs', () => {
    const onPass = vi.fn()
    const onFail = vi.fn()
    render(<Quiz questions={questions} onPass={onPass} onFail={onFail} />)
    pick(1, 'A')
    pick(2, 'B')
    pick(3, 'C')
    fireEvent.click(check())
    expect(screen.getByRole('status')).toHaveTextContent('1 of 3. You need 2 to pass.')
    expect(onPass).not.toHaveBeenCalled()
    expect(onFail).toHaveBeenCalledTimes(1)
    expect(screen.getAllByText('Not quite.')).toHaveLength(2)
    expect(screen.getAllByText('Correct answer')).toHaveLength(3)
    expect(screen.getAllByText('Your answer')).toHaveLength(2)
    expect(screen.getByText('Explanation 2')).toBeInTheDocument()
    expect(screen.getByText('Explanation 3')).toBeInTheDocument()
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('works without onFail', () => {
    render(<Quiz questions={questions} onPass={() => {}} />)
    pick(1, 'B')
    pick(2, 'B')
    pick(3, 'B')
    expect(() => fireEvent.click(check())).not.toThrow()
  })

  it('Try again clears answers, reshuffles questions and options, and focuses the first question', () => {
    render(<Quiz questions={questions} onPass={() => {}} rand={sequence(...Array(6).fill(0.999), 0)} />)
    pick(1, 'B')
    pick(2, 'B')
    pick(3, 'B')
    fireEvent.click(check())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    const groups = screen.getAllByRole('group')
    // rand=0 turns [1,2,3] into [2,3,1]
    expect(groups[0]).toHaveAccessibleName(/Prompt 2/)
    expect(groups[1]).toHaveAccessibleName(/Prompt 3/)
    expect(groups[2]).toHaveAccessibleName(/Prompt 1/)
    // and options [A,B,C] into [B,C,A]
    expect(within(groups[0]).getAllByRole('radio')[0]).toHaveAccessibleName('Q2 option B')
    expect(within(groups[0]).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      'Q2 option B',
      'Q2 option C',
      'Q2 option A',
    ])
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).not.toBeChecked()
      expect(radio).toBeEnabled()
    }
    expect(screen.queryByText('Explanation 2')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(check()).toHaveAttribute('aria-disabled', 'true')
    expect(within(groups[0]).getByText(/Prompt 2/)).toHaveFocus()
  })

  it('scores against the answer id after options are reshuffled, and passes once after a retry', () => {
    const onPass = vi.fn()
    render(<Quiz questions={questions} onPass={onPass} rand={() => 0} />)
    pick(1, 'B')
    pick(2, 'B')
    pick(3, 'B')
    fireEvent.click(check())
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    pick(1, 'A')
    pick(2, 'A')
    pick(3, 'A')
    fireEvent.click(check())
    expect(screen.getByRole('status')).toHaveTextContent('You passed: 3 of 3.')
    expect(onPass).toHaveBeenCalledTimes(1)
  })

  it('moves focus to the results after checking (pass and fail)', () => {
    const { unmount } = render(<Quiz questions={questions} onPass={() => {}} />)
    pick(1, 'A')
    pick(2, 'A')
    pick(3, 'A')
    fireEvent.click(check())
    expect(screen.getByRole('status')).toHaveFocus()
    unmount()
    render(<Quiz questions={questions} onPass={() => {}} />)
    pick(1, 'B')
    pick(2, 'B')
    pick(3, 'B')
    fireEvent.click(check())
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    // B12: the focused result comes before Try again, so the next Tab reaches it (no Shift+Tab).
    const tryAgain = screen.getByRole('button', { name: 'Try again' })
    expect(screen.getByRole('status').compareDocumentPosition(tryAgain) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('numbers the questions', () => {
    render(<Quiz questions={questions} onPass={() => {}} />)
    expect(screen.getAllByRole('group')[1]).toHaveAccessibleName(/^2\. Prompt 2/)
  })
})
