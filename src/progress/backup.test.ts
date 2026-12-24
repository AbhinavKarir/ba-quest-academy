import { beforeEach, describe, expect, it, vi } from 'vitest'
import { backupFileName, makeBackup, readBackup, replaceProgress } from './backup'
import { __resetProgressMemoryForTests, defaultProgress, loadProgress, saveProgress, type Progress } from './store'
import { PROGRESS_EVENT } from './useProgress'

const NOW = new Date('2026-12-24T01:30:00Z')
const full: Progress = {
  ...defaultProgress(),
  xp: 120,
  completedLevels: ['the-card'],
  badges: ['badge-the-card'],
  labStories: [{ story: 'As a “saver”, I want…', criteria: 'Given é\nThen ✓', priority: "Won't" }],
  labBacklog: ['As a “saver”, I want…'],
  drafts: { lab: { story: 'half', criteria: '' } },
}

beforeEach(() => {
  localStorage.clear()
  __resetProgressMemoryForTests()
})

describe('backup file', () => {
  it('comes back exactly as it was saved', () => {
    expect(readBackup(makeBackup(full, NOW))).toEqual({ savedAt: NOW.toISOString(), progress: full })
    expect(backupFileName('2026-12-23')).toBe('ba-quest-backup-2026-12-23.json')
  })

  it('never holds the leaderboard code', () => {
    localStorage.setItem('bqa.board.v1', JSON.stringify({ token: 'c'.repeat(64) }))
    saveProgress(full)
    expect(makeBackup(loadProgress(), NOW)).not.toContain('cccc')
  })

  it.each([
    ['empty', ''],
    ['not JSON', 'hello'],
    ['null', 'null'],
    ['another app', JSON.stringify({ app: 'other', kind: 'backup', progress: full })],
    ['a bare save', JSON.stringify(full)],
    ['no progress', JSON.stringify({ app: 'ba-quest-academy', kind: 'backup', savedAt: '' })],
    ['a broken core field', makeBackup({ ...full, completedLevels: 'all' as unknown as string[] }, NOW)],
    ['a newer version', makeBackup({ ...full, version: 2 as 1 }, NOW)],
  ])('refuses %s', (_, text) => {
    expect(readBackup(text)).toBeNull()
  })

  it('tidies odd numbers and an unreadable date', () => {
    const odd = JSON.parse(makeBackup({ ...full, xp: -5.5, streak: { count: 2.9, lastDay: null } }, NOW))
    odd.savedAt = 'yesterday'
    const back = readBackup(JSON.stringify(odd))!
    expect(back.savedAt).toBeNull()
    expect(back.progress.xp).toBe(0)
    expect(back.progress.streak.count).toBe(2)
  })

  it('replacing keeps this browser’s sound choice and tells the page', () => {
    const quiet = { ...defaultProgress().sound, on: false }
    saveProgress({ ...defaultProgress(), sound: quiet })
    const heard = vi.fn()
    window.addEventListener(PROGRESS_EVENT, heard)
    replaceProgress(full)
    window.removeEventListener(PROGRESS_EVENT, heard)
    expect(loadProgress()).toEqual({ ...full, sound: quiet })
    expect(heard).toHaveBeenCalledOnce()
  })
})
