import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLevels } from '../../content/levels'
import { __resetIdentityMemoryForTests, loadIdentity, saveIdentity } from '../../leaderboard/identity'
import { makeBackup, MAX_BACKUP_BYTES } from '../../progress/backup'
import { __resetProgressMemoryForTests, defaultProgress, loadProgress, saveProgress, type Progress } from '../../progress/store'
import { downloadText } from '../practice/download'
import { MyWork } from './MyWork'
import { LEVEL_SKILLS } from './skills'

vi.mock('../practice/download', () => ({ downloadText: vi.fn() }))

const story = (n: number, criteria = '') => ({ story: `As a saver, I want thing ${n}, so that it helps.`, criteria, priority: 'Should' as const })
const seed = (p: Partial<Progress>) => saveProgress({ ...defaultProgress(), ...p })
const show = () => render(<MemoryRouter><MyWork /></MemoryRouter>)
const sheet = () => screen.getByRole('article', { name: 'Your summary page' })
const button = (name: string) => screen.getByRole('button', { name })
const fileInput = () => screen.getByLabelText('Restore from a backup file')
const pick = async (text: string, size?: number) => {
  const file = new File([text], 'b.json', { type: 'application/json' })
  Object.defineProperty(file, 'text', { value: async () => text })
  if (size) Object.defineProperty(file, 'size', { value: size })
  await act(async () => { fireEvent.change(fileInput(), { target: { files: [file] } }) })
}

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
  __resetIdentityMemoryForTests()
  vi.mocked(downloadText).mockClear()
})
afterEach(() => vi.unstubAllGlobals())

describe('My work: the summary', () => {
  it('every level has a plain skill line', () => {
    expect(Object.keys(LEVEL_SKILLS)).toEqual(loadLevels().map((l) => l.id))
  })

  it('a new learner is told what to do, with nothing to print', () => {
    show()
    expect(screen.getByText(/There’s nothing to show yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Print or save as PDF' })).toBeNull()
    expect(screen.queryByRole('article')).toBeNull()
  })

  it('shows the finished levels, badges, chosen stories and their criteria', () => {
    seed({ xp: 50, completedLevels: ['the-card'], badges: ['badge-the-card'], challengesDone: ['x'], labStories: [story(1, '- Given a\n2. When b')], labBacklog: [story(1).story] })
    show()
    const s = within(sheet())
    expect(s.getByText(/1 of 7 levels · 1 of 18 challenges · 0 of 2 case studies/)).toBeInTheDocument()
    expect(s.getByText(LEVEL_SKILLS['the-card'])).toBeInTheDocument()
    expect(s.getByText('Card carrier')).toBeInTheDocument()
    expect(s.getByText(story(1).story)).toBeInTheDocument()
    expect(s.getByText('Given a')).toBeInTheDocument()
    expect(s.getByText('When b')).toBeInTheDocument()
    expect(s.getByText(/not a certificate/)).toBeInTheDocument()
  })

  it('starts with three stories, and ticking changes what is on the page', () => {
    const labStories = [1, 2, 3, 4].map((n) => story(n))
    seed({ labStories, labBacklog: labStories.map((s) => s.story) })
    show()
    const boxes = () => screen.getAllByRole('checkbox')
    expect(boxes().map((b) => (b as HTMLInputElement).checked)).toEqual([true, true, true, false])
    fireEvent.click(boxes()[3])
    fireEvent.click(boxes()[0])
    expect(boxes().map((b) => (b as HTMLInputElement).checked)).toEqual([false, true, true, true])
    const s = within(sheet())
    expect(s.queryByText(story(1).story)).toBeNull()
    expect(s.getByText(story(4).story)).toBeInTheDocument()
  })

  it('puts a typed name on the page, does not save it, and Print opens the print window', () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    seed({ labStories: [story(1)], labBacklog: [story(1).story] })
    show()
    fireEvent.change(screen.getByLabelText('Your name (optional)'), { target: { value: 'Sam Lee' } })
    expect(within(sheet()).getByText('Sam Lee')).toBeInTheDocument()
    fireEvent.click(button('Print or save as PDF'))
    expect(print).toHaveBeenCalledOnce()
    expect(JSON.stringify(localStorage)).not.toContain('Sam Lee')
  })
})

describe('My work: backup and restore', () => {
  const mine: Partial<Progress> = { xp: 20, labStories: [story(1)], labBacklog: [story(1).story] }
  const theirs: Progress = { ...defaultProgress(), xp: 130, completedLevels: ['the-card'], badges: ['badge-the-card'], challengesDone: ['two-in-one'], labStories: [story(7), story(8)], labBacklog: [story(7).story, story(8).story] }
  const text = makeBackup(theirs, new Date('2026-12-20T15:00:00Z'))

  it('downloads a dated file with the progress in it', () => {
    seed(mine)
    show()
    fireEvent.click(button('Download a backup'))
    const [name, body, type] = vi.mocked(downloadText).mock.calls[0]
    expect(name).toMatch(/^ba-quest-backup-\d{4}-\d\d-\d\d\.json$/)
    expect(JSON.parse(body).progress.xp).toBe(20)
    expect(type).toBe('application/json')
  })

  it('shows what is in the file first; Cancel changes nothing', async () => {
    seed(mine)
    show()
    await pick(text)
    const h = screen.getByRole('heading', { name: 'Backup from 20 December 2026' })
    expect(document.activeElement).toBe(h)
    expect(screen.getByText('In the backup: 130 XP, 1 of 7 levels, 1 badge and 2 saved stories.')).toBeInTheDocument()
    expect(screen.getByText('In this browser: 20 XP, 0 of 7 levels, 0 badges and 1 saved story.')).toBeInTheDocument()
    fireEvent.click(button('Cancel'))
    expect(loadProgress().xp).toBe(20)
    expect(document.activeElement).toBe(fileInput())
  })

  it('restores, updates the page, and can be undone', async () => {
    seed(mine)
    show()
    await pick(text)
    fireEvent.click(button('Replace with this backup'))
    expect(loadProgress()).toEqual(theirs)
    expect(within(sheet()).getByText(story(7).story)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('backup-status')).toHaveTextContent('Backup restored.'))
    expect(document.activeElement).toBe(button('Undo the restore'))
    fireEvent.click(button('Undo the restore'))
    expect(loadProgress()).toEqual({ ...defaultProgress(), ...mine })
    expect(screen.queryByRole('button', { name: 'Undo the restore' })).toBeNull()
  })

  it.each([['a wrong file', 'holiday photo', undefined], ['a huge file', text, MAX_BACKUP_BYTES + 1]])('refuses %s and changes nothing', async (_, body, size) => {
    seed(mine)
    show()
    await pick(body, size)
    await waitFor(() => expect(screen.getByTestId('backup-status')).toHaveTextContent(/isn’t a BA Quest Academy backup/))
    expect(screen.queryByRole('button', { name: 'Replace with this backup' })).toBeNull()
    expect(loadProgress().xp).toBe(20)
  })

  it('restored items never count for this week on the online board', async () => {
    saveIdentity({ token: 'c'.repeat(64), nickname: 'Sam', cls: null, joinedAt: '2026-12-01T00:00:00Z', synced: [], backfill: [], pending: false })
    seed(mine)
    show()
    await pick(text)
    fireEvent.click(button('Replace with this backup'))
    expect(loadIdentity()!.backfill).toEqual(['challenge:two-in-one'])
  })
})
