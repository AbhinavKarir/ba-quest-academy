import { z } from 'zod'
import { loadProgress, ProgressSchema, saveProgress, type Progress } from './store'
import { PROGRESS_EVENT } from './useProgress'

/**
 * A backup is a small text file (JSON) with the learner's progress. It never holds the online board's
 * secret code: that code proves who the learner is, so it stays in its own browser.
 */
const APP = 'ba-quest-academy'

/** Far above any real save; a larger file is not one of ours, and could fill the browser's storage. */
export const MAX_BACKUP_BYTES = 1024 * 1024

export type Backup = { savedAt: string | null; progress: Progress }

const BackupSchema = z.object({
  app: z.literal(APP),
  kind: z.literal('backup'),
  savedAt: z.string().catch(''),
  progress: ProgressSchema,
})

export function backupFileName(day: string): string {
  return `ba-quest-backup-${day}.json`
}

export function makeBackup(p: Progress, now: Date): string {
  return `${JSON.stringify({ app: APP, kind: 'backup', savedAt: now.toISOString(), progress: p }, null, 2)}\n`
}

const wholeNumber = (n: number) => Math.max(0, Math.trunc(n))

/** The backup in a file's text, or null when it is not one of ours or is damaged. */
export function readBackup(text: string): Backup | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  const parsed = BackupSchema.safeParse(data)
  if (!parsed.success) return null
  const { savedAt, progress } = parsed.data
  return {
    savedAt: Number.isNaN(Date.parse(savedAt)) ? null : savedAt,
    progress: {
      ...progress,
      xp: wholeNumber(progress.xp),
      streak: { ...progress.streak, count: wholeNumber(progress.streak.count) },
    },
  }
}

/** Puts `p` in place of this browser's progress, keeping this browser's own sound choice. */
export function replaceProgress(p: Progress): void {
  saveProgress({ ...p, sound: loadProgress().sound })
  window.dispatchEvent(new Event(PROGRESS_EVENT))
}
