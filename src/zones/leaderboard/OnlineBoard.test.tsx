import { act, fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSite, type SiteInfo } from '../../content/site'
import type { TopResult } from '../../leaderboard/api'
import {
  __resetIdentityMemoryForTests,
  clearIdentity,
  loadIdentity,
  notifyBoard,
  saveIdentity,
  type Identity,
} from '../../leaderboard/identity'
import { OnlineBoard } from './OnlineBoard'

/** The join form links to the Privacy page, so the board renders inside a router. */
const render = (ui: ReactElement) => rtlRender(ui, { wrapper: MemoryRouter })

// A fake api and sync module: the UI is tested on its own; the client has its own tests.
const fake = vi.hoisted(() => ({
  status: 'idle' as string,
  listeners: new Set<(s: string) => void>(),
  join: vi.fn(),
  rename: vi.fn(),
  leave: vi.fn(),
  forget: vi.fn(),
  top: vi.fn(),
}))

vi.mock('../../leaderboard/sync', () => ({
  joinAndBackfill: (...a: unknown[]) => fake.join(...a),
  renameOnBoard: (...a: unknown[]) => fake.rename(...a),
  leaveBoard: (...a: unknown[]) => fake.leave(...a),
  forgetOnThisDevice: (...a: unknown[]) => fake.forget(...a),
  subscribeSync: (fn: (s: string) => void) => {
    fake.listeners.add(fn)
    return () => {
      fake.listeners.delete(fn)
    }
  },
  syncStatus: () => fake.status,
}))

vi.mock('../../leaderboard/api', () => ({
  top: (...a: unknown[]) => fake.top(...a),
}))

const TOKEN = 'a'.repeat(64)

function identity(extra: Partial<Identity> = {}): Identity {
  return {
    token: TOKEN,
    nickname: 'Sam Lee',
    cls: null,
    joinedAt: '2026-12-21T17:00:00.000Z',
    synced: [],
    backfill: [],
    pending: false,
    ...extra,
  }
}

function joined(extra: Partial<Identity> = {}) {
  saveIdentity(identity(extra))
}

/** Sync status changes, as the real sync module reports them. */
function emitSync(s: string) {
  act(() => {
    fake.status = s
    for (const fn of fake.listeners) fn(s)
  })
}

const rows = [
  { rank: 1, nickname: 'Ada Q', class: 'YORKVILLE-W27', points: 120 },
  { rank: 2, nickname: 'Sam Lee', class: null, points: 60 },
  { rank: 3, nickname: 'Bo_3', class: null, points: 20 },
]

function board(extra: Partial<Extract<TopResult, { ok: true }>> = {}): TopResult {
  return { ok: true, rows, me: { rank: 2, nickname: 'Sam Lee', points: 60 }, weekStart: '2026-12-21', ...extra }
}

const site = (email: string | null): SiteInfo => ({ ...loadSite(), email })

beforeEach(() => {
  localStorage.clear()
  __resetIdentityMemoryForTests()
  fake.status = 'idle'
  fake.listeners.clear()
  vi.stubEnv('VITE_BOARD_URL', 'https://abc.supabase.co')
  vi.stubEnv('VITE_BOARD_KEY', 'sb_publishable_test')
  fake.top.mockReset().mockResolvedValue(board())
  fake.join.mockReset().mockImplementation(async (nickname: string, cls: string | null) => {
    saveIdentity(identity({ nickname, cls }))
    notifyBoard()
    return { ok: true, nickname }
  })
  fake.rename.mockReset().mockImplementation(async (nickname: string, cls: string | null) => {
    saveIdentity({ ...loadIdentity()!, nickname, cls })
    notifyBoard()
    return { ok: true, nickname }
  })
  fake.leave.mockReset().mockImplementation(async () => {
    clearIdentity()
    notifyBoard()
    return { ok: true }
  })
  fake.forget.mockReset().mockImplementation(() => {
    clearIdentity()
    notifyBoard()
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
})

const nicknameBox = () => screen.getByRole('textbox', { name: 'Nickname' })
const classBox = () => screen.getByRole('textbox', { name: /^Class code \(optional\)/ })
const heading = () => screen.getByRole('heading', { level: 2, name: 'Online board' })
const loadingLine = () => screen.getByTestId('board-loading')

function typeJoin(nickname: string, cls = '') {
  fireEvent.change(nicknameBox(), { target: { value: nickname } })
  fireEvent.change(classBox(), { target: { value: cls } })
  fireEvent.click(screen.getByRole('button', { name: 'Join the board' }))
}

/** The ids an element's aria-describedby points at, resolved to their text. */
function description(el: HTMLElement): string {
  return (el.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
}

describe('OnlineBoard switched off', () => {
  it('says the board is not switched on, that the personal board works without it, and sends nothing', () => {
    vi.stubEnv('VITE_BOARD_KEY', '')
    joined()
    render(<OnlineBoard />)
    expect(screen.getByText("The online board isn’t switched on yet.")).toBeInTheDocument()
    expect(screen.getByText('Your personal board works without it.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(fake.top).not.toHaveBeenCalled()
  })
})

describe('OnlineBoard not joined', () => {
  it('explains what joining stores, with labelled inputs, and sends nothing before joining', () => {
    render(<OnlineBoard />)
    // The view heading "Online board" is the one focus target; the form heading is not focusable.
    expect(screen.getByRole('heading', { level: 3, name: 'Join the board' })).not.toHaveAttribute('tabindex')
    const text = screen.getByTestId('join-explainer').textContent ?? ''
    expect(text).toMatch(/optional/i)
    expect(text).toMatch(/not your real name/)
    expect(text.replace(/\s+/g, ' ')).toContain(
      'Anyone can see your nickname, your class code and your points on the board. The board stores your nickname, your class code if you add one, each item you finish with its points, the time it reached the board and whether it counts toward this week, and when you joined or changed your nickname or class code. It also keeps a scrambled copy of a secret code saved in this browser, so only this browser can change or remove your entry. It never asks for your real name or email. Supabase, which hosts the board, may keep server logs that include IP addresses. More on the Privacy page',
    )
    const explainer = within(screen.getByTestId('join-explainer'))
    expect(explainer.getByRole('link', { name: 'More on the Privacy page' })).toHaveAttribute('href', '/privacy')
    expect(text).toMatch(/for fun and may be imperfect/)
    expect(nicknameBox()).toBeInTheDocument()
    expect(classBox()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Join the board' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
    expect(fake.top).not.toHaveBeenCalled()
  })

  it('checks the nickname before sending and ties the error to the field', () => {
    render(<OnlineBoard />)
    expect(description(nicknameBox())).toBe("3 to 20 letters, numbers, spaces, dashes or underscores. Pick one that isn’t your real name.")
    typeJoin('ab')
    const box = nicknameBox()
    expect(box).toHaveAttribute('aria-invalid', 'true')
    expect(description(box)).toContain('Use 3 to 20 letters, numbers, spaces, dashes or underscores.')
    expect(box).toHaveFocus()
    expect(fake.join).not.toHaveBeenCalled()
  })

  it('checks the class code before sending and ties the error to that field', () => {
    render(<OnlineBoard />)
    typeJoin('Sam Lee', 'x!')
    const box = classBox()
    expect(box).toHaveAttribute('aria-invalid', 'true')
    expect(description(box)).toContain('Class codes use 3 to 24 letters, numbers and dashes, like YORKVILLE-W27.')
    expect(nicknameBox()).toHaveAttribute('aria-invalid', 'false')
    expect(box).toHaveFocus()
    expect(fake.join).not.toHaveBeenCalled()
  })

  it.each([
    ['nickname-blocked', 'Choose a different nickname.', 'nickname'],
    ['nickname-taken', 'That nickname is taken. Try another.', 'nickname'],
    ['nickname-format', 'Use 3 to 20 letters, numbers, spaces, dashes or underscores.', 'nickname'],
    ['class-format', 'Class codes use 3 to 24 letters, numbers and dashes, like YORKVILLE-W27.', 'class'],
    ['class-blocked', 'Choose a different class code.', 'class'],
  ] as const)('shows the server reason %s on its field', async (reason, copy, field) => {
    fake.join.mockResolvedValue({ ok: false, reason })
    render(<OnlineBoard />)
    typeJoin('Sam Lee', 'CLASS-A')
    const box = field === 'nickname' ? nicknameBox() : classBox()
    await waitFor(() => expect(box).toHaveAttribute('aria-invalid', 'true'))
    expect(description(box)).toContain(copy)
    expect(box).toHaveFocus()
  })

  it.each([
    ['busy', 'Lots of people are joining right now. Try again in a minute.'],
    ['offline', 'The board can’t be reached right now. Your progress is safe on this device.'],
    ['storage', 'This browser isn’t saving data, so you can’t join from it.'],
  ] as const)('shows the form-wide reason %s, tied to the Join button', async (reason, copy) => {
    fake.join.mockResolvedValue({ ok: false, reason })
    render(<OnlineBoard />)
    typeJoin('Sam Lee')
    await waitFor(() => expect(screen.getByTestId('join-error')).toHaveTextContent(copy))
    expect(description(screen.getByRole('button', { name: /Join the board|Try again/ }))).toContain(copy)
    expect(nicknameBox()).toHaveAttribute('aria-invalid', 'false')
  })

  it('joins with the trimmed nickname and upper-case class, moves focus to the board heading and says so', async () => {
    render(<OnlineBoard />)
    typeJoin(' Sam Lee ', 'yorkville-w27')
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(fake.join).toHaveBeenCalledWith('Sam Lee', 'YORKVILLE-W27')
    expect(heading()).toHaveAttribute('tabindex', '-1')
    await waitFor(() => expect(screen.getByTestId('board-status')).toHaveTextContent('You’re on the board as Sam Lee.'))
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })

  it('moves focus and says so as soon as the join is confirmed, before the backfill ends', async () => {
    let finishBackfill: () => void = () => {}
    fake.join.mockImplementation(async (nickname: string, cls: string | null) => {
      saveIdentity(identity({ nickname, cls, pending: true }))
      notifyBoard()
      await Promise.resolve()
      saveIdentity(identity({ nickname, cls }))
      notifyBoard()
      await new Promise<void>((r) => (finishBackfill = r))
      return { ok: true, nickname }
    })
    render(<OnlineBoard />)
    typeJoin('Sam Lee')
    await waitFor(() => expect(heading()).toHaveFocus())
    await waitFor(() => expect(screen.getByTestId('board-status')).toHaveTextContent('You’re on the board as Sam Lee.'))
    expect(await screen.findByRole('table')).toBeInTheDocument()
    await act(async () => finishBackfill())
    expect(heading()).toHaveFocus()
    expect(screen.getByTestId('board-status')).toHaveTextContent('You’re on the board as Sam Lee.')
  })

  it('sends an empty class code as no class', async () => {
    render(<OnlineBoard />)
    typeJoin('Sam Lee', '   ')
    await waitFor(() => expect(fake.join).toHaveBeenCalledWith('Sam Lee', null))
  })
})

describe('OnlineBoard pending join', () => {
  it('shows "Joining as" with the stored nickname, ignores typing, and Try again re-sends', async () => {
    joined({ pending: true, nickname: 'Sam Lee', cls: 'CLASS-A' })
    fake.join.mockResolvedValueOnce({ ok: false, reason: 'offline' })
    render(<OnlineBoard />)
    expect(screen.getByTestId('join-pending')).toHaveTextContent('Joining as Sam Lee.')
    expect(nicknameBox()).toHaveValue('Sam Lee')
    expect(nicknameBox()).toHaveAttribute('readonly')
    expect(classBox()).toHaveValue('CLASS-A')
    expect(classBox()).toHaveAttribute('readonly')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(fake.join).toHaveBeenCalledWith('Sam Lee', 'CLASS-A'))
    await waitFor(() =>
      expect(screen.getByTestId('join-error')).toHaveTextContent('The board can’t be reached right now. Your progress is safe on this device.'),
    )
    expect(screen.getByTestId('join-pending')).toHaveTextContent('Joining as Sam Lee.')
    fake.join.mockImplementationOnce(async () => {
      saveIdentity(identity({ nickname: 'Sam Lee', cls: 'CLASS-A' }))
      notifyBoard()
      return { ok: true, nickname: 'Sam Lee' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })

  it('a pending join confirmed in the background moves focus from the join form and says so', async () => {
    joined({ pending: true, nickname: 'Sam Lee' })
    render(<OnlineBoard />)
    screen.getByRole('button', { name: 'Try again' }).focus()
    act(() => {
      joined({ nickname: 'Sam Lee' })
      notifyBoard()
    })
    expect(heading()).toHaveFocus()
    await waitFor(() => expect(screen.getByTestId('board-status')).toHaveTextContent('You’re on the board as Sam Lee.'))
  })

  it('a pending join confirmed in the background leaves focus alone when it is elsewhere on the page', async () => {
    joined({ pending: true, nickname: 'Sam Lee' })
    render(
      <>
        <button type="button">Elsewhere</button>
        <OnlineBoard />
      </>,
    )
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })
    elsewhere.focus()
    act(() => {
      joined({ nickname: 'Sam Lee' })
      notifyBoard()
    })
    expect(elsewhere).toHaveFocus()
    await waitFor(() => expect(screen.getByTestId('board-status')).toHaveTextContent('You’re on the board as Sam Lee.'))
  })

  it('says a pending join refused in the background did not go through', async () => {
    joined({ pending: true, nickname: 'Sam Lee' })
    render(<OnlineBoard />)
    act(() => {
      clearIdentity()
      notifyBoard()
    })
    await waitFor(() =>
      expect(screen.getByTestId('board-status')).toHaveTextContent('Your join didn’t go through. Choose a nickname and try again.'),
    )
    expect(screen.getByRole('button', { name: 'Join the board' })).toBeInTheDocument()
  })

  it("shows a refusal of the form's own join on the field, not as a background refusal", async () => {
    fake.join.mockImplementation(async (nickname: string) => {
      saveIdentity(identity({ nickname, pending: true }))
      notifyBoard()
      await Promise.resolve()
      clearIdentity()
      notifyBoard()
      return { ok: false, reason: 'nickname-taken' }
    })
    render(<OnlineBoard />)
    typeJoin('Sam Lee')
    await waitFor(() => expect(nicknameBox()).toHaveAttribute('aria-invalid', 'true'))
    await new Promise((r) => setTimeout(r, 80))
    expect(screen.getByTestId('board-status')).toBeEmptyDOMElement()
  })

  it('shows the pending state as soon as another part of the page writes it', () => {
    render(<OnlineBoard />)
    expect(screen.queryByTestId('join-pending')).toBeEmptyDOMElement()
    act(() => {
      joined({ pending: true, nickname: 'Other Name' })
      notifyBoard()
    })
    expect(screen.getByTestId('join-pending')).toHaveTextContent('Joining as Other Name.')
  })
})

describe('OnlineBoard joined', () => {
  it('loads this week for everyone with the token, behind an always-rendered loading line', async () => {
    let resolve: (r: TopResult) => void = () => {}
    fake.top.mockReturnValueOnce(new Promise<TopResult>((r) => (resolve = r)))
    joined()
    render(<OnlineBoard />)
    expect(loadingLine()).toHaveAttribute('role', 'status')
    expect(loadingLine()).toHaveTextContent('Loading the board.')
    expect(fake.top).toHaveBeenCalledWith('week', null, TOKEN)
    await act(async () => resolve(board()))
    expect(loadingLine()).toBeInTheDocument()
    expect(loadingLine()).toBeEmptyDOMElement()
    expect(screen.getByTestId('board-status')).toHaveAttribute('role', 'status')
  })

  it('has a period switch with aria-pressed, and All time asks for all time', async () => {
    joined()
    render(<OnlineBoard />)
    const group = screen.getByRole('group', { name: 'Choose a period' })
    const week = within(group).getByRole('button', { name: 'This week' })
    const all = within(group).getByRole('button', { name: 'All time' })
    expect(week).toHaveAttribute('aria-pressed', 'true')
    expect(all).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('group', { name: 'Choose who to show' })).toBeNull()
    fireEvent.click(all)
    expect(all).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(fake.top).toHaveBeenLastCalledWith('all', null, TOKEN))
  })

  it('has a class switch when a class code is set', async () => {
    joined({ cls: 'YORKVILLE-W27' })
    render(<OnlineBoard />)
    const group = screen.getByRole('group', { name: 'Choose who to show' })
    const everyone = within(group).getByRole('button', { name: 'Everyone' })
    const mine = within(group).getByRole('button', { name: 'YORKVILLE-W27' })
    expect(everyone).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(mine)
    expect(mine).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(fake.top).toHaveBeenLastCalledWith('week', 'YORKVILLE-W27', TOKEN))
    expect(await screen.findByRole('table')).toHaveAccessibleName(/class YORKVILLE-W27/)
  })

  it('shows a table with a caption, scoped column headers and the learner row marked in text', async () => {
    joined()
    render(<OnlineBoard />)
    const table = await screen.findByRole('table', { name: /This week/ })
    const headers = within(table).getAllByRole('columnheader')
    expect(headers.map((h) => h.textContent)).toEqual(['Rank', 'Nickname', 'Class', 'Points'])
    for (const h of headers) expect(h).toHaveAttribute('scope', 'col')
    const bodyRows = within(table).getAllByRole('row').slice(1)
    expect(bodyRows).toHaveLength(3)
    expect(bodyRows[0]).toHaveTextContent('1Ada QYORKVILLE-W27120')
    expect(bodyRows[1]).toHaveTextContent('Sam Lee (you)')
    expect(bodyRows[0]).not.toHaveTextContent('(you)')
    expect(bodyRows[2]).not.toHaveTextContent('(you)')
    expect(screen.queryByText(/^Your place:/)).toBeNull()
  })

  it('shows the week start, spelled out by hand', async () => {
    fake.top.mockResolvedValue(board({ weekStart: '2027-03-08' }))
    joined()
    render(<OnlineBoard />)
    const line = await screen.findByText(/^Week of/)
    expect(line).toHaveTextContent('Week of 8 March 2027')
    expect(line.querySelector('time')).toHaveAttribute('datetime', '2027-03-08')
  })

  it('shows "Your place" when the learner is outside the top 50', async () => {
    fake.top.mockResolvedValue(board({ me: { rank: 72, nickname: 'Sam Lee', points: 10 }, rows: rows.filter((r) => r.nickname !== 'Sam Lee') }))
    joined()
    render(<OnlineBoard />)
    expect(await screen.findByText('Your place: 72')).toBeInTheDocument()
    expect(screen.getByRole('table')).not.toHaveTextContent('(you)')
  })

  it.each([
    ['week', 'Your place: not on this week’s board yet. Finish a task this week to get on it.'],
    ['all', 'Your place: not on this board yet. Finish a task to get on it.'],
  ] as const)('says the learner is not on the %s board yet when they have no points there', async (period, copy) => {
    fake.top.mockResolvedValue(board({ me: { rank: null, nickname: 'Sam Lee', points: 0 }, rows: rows.filter((r) => r.nickname !== 'Sam Lee') }))
    joined()
    render(<OnlineBoard />)
    if (period === 'all') fireEvent.click(screen.getByRole('button', { name: 'All time' }))
    expect(await screen.findByText(copy)).toBeInTheDocument()
  })

  it('shows the empty state for a week with no scores', async () => {
    fake.top.mockResolvedValue(board({ rows: [], me: { rank: null, nickname: 'Sam Lee', points: 0 } }))
    joined()
    render(<OnlineBoard />)
    expect(await screen.findByText('No scores yet this week. Finish a task to be first.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('says the board cannot be reached when loading fails', async () => {
    fake.top.mockResolvedValue({ ok: false, reason: 'offline' })
    joined()
    render(<OnlineBoard />)
    await waitFor(() =>
      expect(loadingLine()).toHaveTextContent("The board can’t be reached right now. Your progress is safe on this device."),
    )
  })

  it('says scores will be added later after a slow down, and that the board is out of reach when sync is offline', async () => {
    joined()
    render(<OnlineBoard />)
    await screen.findByRole('table')
    emitSync('slow-down')
    expect(loadingLine()).toHaveTextContent('Lots of scores at once. Yours will be added in a few minutes.')
    emitSync('offline')
    expect(loadingLine()).toHaveTextContent("The board can’t be reached right now. Your progress is safe on this device.")
  })

  it('reloads the board once a sync has sent new scores', async () => {
    joined()
    render(<OnlineBoard />)
    await screen.findByRole('table')
    expect(fake.top).toHaveBeenCalledTimes(1)
    emitSync('syncing')
    emitSync('idle')
    await waitFor(() => expect(fake.top).toHaveBeenCalledTimes(2))
  })

  it('renders nicknames and class codes as plain text', async () => {
    fake.top.mockResolvedValue(board({ rows: [{ rank: 1, nickname: '<b>bold</b>', class: '<i>X</i>', points: 5 }], me: null }))
    joined()
    render(<OnlineBoard />)
    const table = await screen.findByRole('table')
    expect(table).toHaveTextContent('<b>bold</b>')
    expect(table.querySelector('b, i')).toBeNull()
  })

  it('says so and shows the join form again when the board forgets this device', async () => {
    joined()
    render(<OnlineBoard />)
    await screen.findByRole('table')
    act(() => {
      clearIdentity()
      notifyBoard()
    })
    await waitFor(() => expect(screen.getByTestId('board-status')).toHaveTextContent('This device isn’t on the board any more.'))
    expect(screen.getByRole('button', { name: 'Join the board' })).toBeInTheDocument()
  })

  it('moves focus to the board heading when the device is forgotten while focus is in the entry', async () => {
    joined()
    render(<OnlineBoard />)
    await screen.findByRole('table')
    screen.getByRole('button', { name: 'Leave the board' }).focus()
    act(() => {
      clearIdentity()
      notifyBoard()
    })
    expect(heading()).toHaveFocus()
  })
})

describe('OnlineBoard rename', () => {
  it('opens a disclosure with the current values, saves, and returns focus to its button', async () => {
    joined({ cls: 'CLASS-A' })
    render(<OnlineBoard />)
    const toggle = screen.getByRole('button', { name: 'Change nickname or class' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(nicknameBox()).toHaveValue('Sam Lee')
    expect(classBox()).toHaveValue('CLASS-A')
    fireEvent.change(nicknameBox(), { target: { value: 'Sam L' } })
    fireEvent.change(classBox(), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fake.rename).toHaveBeenCalledWith('Sam L', null))
    await waitFor(() => expect(toggle).toHaveFocus())
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(screen.getByTestId('board-status')).toHaveTextContent('Saved. You’re on the board as Sam L.'))
  })

  it.each([
    ['nickname-taken', 'That nickname is taken. Try another.', 'nickname'],
    ['class-blocked', 'Choose a different class code.', 'class'],
  ] as const)('shows %s on its field', async (reason, copy, field) => {
    fake.rename.mockResolvedValue({ ok: false, reason })
    joined()
    render(<OnlineBoard />)
    fireEvent.click(screen.getByRole('button', { name: 'Change nickname or class' }))
    fireEvent.change(nicknameBox(), { target: { value: 'New Name' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const box = field === 'nickname' ? nicknameBox() : classBox()
    await waitFor(() => expect(box).toHaveAttribute('aria-invalid', 'true'))
    expect(description(box)).toContain(copy)
  })

  it('explains the daily limit on a slow down', async () => {
    fake.rename.mockResolvedValue({ ok: false, reason: 'slow-down' })
    joined()
    render(<OnlineBoard />)
    fireEvent.click(screen.getByRole('button', { name: 'Change nickname or class' }))
    fireEvent.change(nicknameBox(), { target: { value: 'New Name' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.getByTestId('rename-error')).toHaveTextContent('You can change your nickname or class 3 times in 24 hours. Try again later.'),
    )
  })

  it('reads a busy rename as the board being out of reach', async () => {
    fake.rename.mockResolvedValue({ ok: false, reason: 'busy' })
    joined()
    render(<OnlineBoard />)
    fireEvent.click(screen.getByRole('button', { name: 'Change nickname or class' }))
    fireEvent.change(nicknameBox(), { target: { value: 'New Name' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.getByTestId('rename-error')).toHaveTextContent('The board can’t be reached right now. Your progress is safe on this device.'),
    )
  })

  it('shows the join form again when the server no longer knows this device', async () => {
    fake.rename.mockImplementation(async () => {
      clearIdentity()
      notifyBoard()
      return { ok: false, reason: 'not-joined' }
    })
    joined()
    render(<OnlineBoard />)
    fireEvent.click(screen.getByRole('button', { name: 'Change nickname or class' }))
    fireEvent.change(nicknameBox(), { target: { value: 'New Name' } })
    screen.getByRole('button', { name: 'Save' }).focus()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByTestId('board-status')).toHaveTextContent('This device isn’t on the board any more.'))
    expect(screen.getByRole('button', { name: 'Join the board' })).toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })
})

describe('OnlineBoard leave', () => {
  const question = 'Leaving removes your nickname and scores from every board. Your progress on this device stays. Leave?'

  it('asks inline, focuses the question, and Stay returns focus to the Leave button', () => {
    joined()
    render(<OnlineBoard />)
    fireEvent.click(screen.getByRole('button', { name: 'Leave the board' }))
    const q = screen.getByText(question)
    expect(q).toHaveFocus()
    expect(screen.getByRole('group', { name: question })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leave the board' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
    expect(screen.queryByText(question)).toBeNull()
    expect(screen.getByRole('button', { name: 'Leave the board' })).toHaveFocus()
    expect(fake.leave).not.toHaveBeenCalled()
  })

  it('Leave leaves, shows the join form and moves focus to the board heading', async () => {
    joined()
    render(<OnlineBoard />)
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: 'Leave the board' }))
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Join the board' })).toBeInTheDocument())
    expect(fake.leave).toHaveBeenCalledTimes(1)
    expect(heading()).toHaveFocus()
    expect(screen.queryByRole('table')).toBeNull()
    await waitFor(() =>
      expect(screen.getByTestId('board-status')).toHaveTextContent('You left the board. Your progress on this device stays.'),
    )
    expect(screen.getByTestId('board-status')).not.toHaveTextContent('any more')
  })

  it('says "Leaving" on the button while the request is out', async () => {
    let done: (r: unknown) => void = () => {}
    fake.leave.mockReturnValue(new Promise((r) => (done = r)))
    joined()
    render(<OnlineBoard />)
    fireEvent.click(screen.getByRole('button', { name: 'Leave the board' }))
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    const busy = await screen.findByRole('button', { name: 'Leaving' })
    expect(busy).toHaveAttribute('aria-disabled', 'true')
    await act(async () => done({ ok: false, reason: 'offline' }))
    expect(screen.queryByRole('button', { name: 'Leaving' })).toBeNull()
  })

  it('keeps the learner on the board when leaving cannot reach it, and offers to forget on this device', async () => {
    fake.leave.mockResolvedValue({ ok: false, reason: 'offline' })
    joined()
    render(<OnlineBoard />)
    fireEvent.click(screen.getByRole('button', { name: 'Leave the board' }))
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    const failed = await screen.findByText("The board can’t be reached, so you’re still on it. Try again later.")
    await waitFor(() => expect(failed).toHaveFocus())
    expect(screen.getByText('Your nickname stays on the board until leaving works or the site owner removes it.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leave the board' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Forget on this device' }))
    expect(fake.forget).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Join the board' })).toBeInTheDocument())
    expect(heading()).toHaveFocus()
    await waitFor(() =>
      expect(screen.getByTestId('board-status')).toHaveTextContent(
        'Forgotten on this device. Your nickname and scores stay on the board until the site owner removes them.',
      ),
    )
  })
})

describe('OnlineBoard report link', () => {
  it('is hidden while site.json has no email', async () => {
    joined()
    render(<OnlineBoard site={site(null)} />)
    await screen.findByRole('table')
    expect(screen.queryByRole('link', { name: 'Report a nickname' })).toBeNull()
  })

  it('opens an email to the site owner when site.json has an email', async () => {
    joined()
    render(<OnlineBoard site={site('owner@example.com')} />)
    await screen.findByRole('table')
    const link = screen.getByRole('link', { name: 'Report a nickname' })
    expect(link.getAttribute('href')).toMatch(/^mailto:owner@example\.com\?subject=/)
  })
})
