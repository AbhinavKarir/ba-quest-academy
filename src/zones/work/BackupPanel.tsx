import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { loadLevels } from '../../content/levels'
import { finishedItems, itemKey } from '../../leaderboard/events'
import { markAsEarlier } from '../../leaderboard/identity'
import { backupFileName, makeBackup, MAX_BACKUP_BYTES, readBackup, replaceProgress, type Backup } from '../../progress/backup'
import { loadProgress, type Progress } from '../../progress/store'
import { torontoDay } from '../../progress/torontoDay'
import { useProgress } from '../../progress/useProgress'
import { Button } from '../../ui'
import { useAnnounce } from '../../ui/useCopy'
import { personalBest } from '../leaderboard/personalBest'
import { downloadText } from '../practice/download'
import { withLegacy } from '../practice/exportStory'
import { longDate } from './longDate'
import styles from './MyWork.module.css'

const NOT_OURS = 'That file isn’t a BA Quest Academy backup, or it’s damaged. Nothing was changed.'

/** Download progress as a file, and put a file's progress back, with a look first and an undo after. */
export function BackupPanel() {
  const uid = useId()
  const levels = useMemo(() => loadLevels(), [])
  const [progress] = useProgress()
  const [found, setFound] = useState<Backup | null>(null)
  // The progress that a restore replaced, so it can be put back while this page is open.
  const [before, setBefore] = useState<Progress | null>(null)
  const { status, announce, clear } = useAnnounce()
  const fileRef = useRef<HTMLInputElement>(null)
  const foundRef = useRef<HTMLHeadingElement>(null)
  const undoRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (found) foundRef.current?.focus()
  }, [found])
  useEffect(() => {
    if (before) undoRef.current?.querySelector('button')?.focus()
  }, [before])

  const summary = (p: Progress) => {
    const b = personalBest(p, levels, new Date())
    const n = withLegacy(p).length
    return `${b.xp} XP, ${b.levelsDone} of ${b.levelsTotal} levels, ${b.badges.length} ${b.badges.length === 1 ? 'badge' : 'badges'} and ${n} saved ${n === 1 ? 'story' : 'stories'}`
  }

  const download = () => {
    const now = new Date()
    downloadText(backupFileName(torontoDay(now)), makeBackup(loadProgress(), now), 'application/json')
    announce('Backup downloaded. Keep the file somewhere safe.')
  }

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    // Choosing the same file again must fire a change again.
    e.target.value = ''
    if (!file) return
    clear()
    setFound(null)
    let backup: Backup | null = null
    try {
      if (file.size <= MAX_BACKUP_BYTES) backup = readBackup(await file.text())
    } catch {
      // unreadable file: reported below
    }
    if (backup) setFound(backup)
    else announce(NOT_OURS)
  }

  const swap = (next: Progress) => {
    markAsEarlier(finishedItems(next, levels).map(itemKey))
    replaceProgress(next)
  }

  const restore = () => {
    if (!found) return
    const old = loadProgress()
    swap(found.progress)
    setFound(null)
    setBefore(old)
    announce('Backup restored.')
  }

  const undo = () => {
    if (!before) return
    swap(before)
    setBefore(null)
    announce('Your earlier progress is back.')
    fileRef.current?.focus()
  }

  const cancel = () => {
    setFound(null)
    announce('Nothing was changed.')
    fileRef.current?.focus()
  }

  return (
    <section aria-labelledby={`${uid}-h`} className={styles.section}>
      <h2 id={`${uid}-h`} className={styles.h2}>Back up your progress</h2>
      <p className={styles.p}>
        Your progress is saved in this browser only, so clearing the browser’s data deletes it. Download a backup now and
        then. You can also use it to move to another phone or computer.
      </p>
      <p className={styles.p}>{`In this browser: ${summary(progress)}.`}</p>
      <div className={styles.row}>
        <Button variant="secondary" onClick={download}>
          Download a backup
        </Button>
      </div>

      <label htmlFor={`${uid}-file`} className={styles.label}>Restore from a backup file</label>
      <input
        ref={fileRef}
        id={`${uid}-file`}
        name="backup"
        type="file"
        accept=".json,application/json"
        className={styles.file}
        aria-describedby={`${uid}-note`}
        onChange={(e) => void choose(e)}
      />
      <p id={`${uid}-note`} className={styles.note}>
        The file stays on your device. You see what’s in it before anything changes.
      </p>

      {found && (
        <div className={styles.found}>
          <h3 ref={foundRef} tabIndex={-1} className={styles.h3}>
            {found.savedAt ? `Backup from ${longDate(torontoDay(new Date(found.savedAt)))}` : 'Backup found'}
          </h3>
          <p className={styles.p}>{`In the backup: ${summary(found.progress)}.`}</p>
          <p className={styles.p}>
            <strong>Restoring replaces everything in this browser</strong>, including saved stories and unfinished writing.
          </p>
          <div className={styles.row}>
            <Button variant="primary" onClick={restore}>
              Replace with this backup
            </Button>
            <Button variant="secondary" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      <p role="status" data-testid="backup-status" className={styles.status}>{status}</p>
      {before && (
        <div ref={undoRef}>
          <Button variant="secondary" onClick={undo}>
            Undo the restore
          </Button>
          <p className={styles.note}>You can undo until you leave this page.</p>
        </div>
      )}
    </section>
  )
}
