import { useEffect, useState } from 'react'
import { PROGRESS_KEY } from '../progress/store'
import { PROGRESS_EVENT } from '../progress/useProgress'
import { boardConfig } from './config'
import { BOARD_EVENT, BOARD_STORAGE_KEY, loadIdentity } from './identity'
import type { SyncStatus } from './sync'

export type { SyncStatus } from './sync'

type SyncModule = typeof import('./sync')
let syncModule: Promise<SyncModule> | null = null

/** The sync engine (api, items, content) is its own chunk, loaded only once a learner has joined. */
function loadSync(): Promise<SyncModule> {
  syncModule ??= import('./sync').catch((err: unknown) => {
    syncModule = null // a failed chunk load can be tried again later
    throw err
  })
  return syncModule
}

const joined = () => boardConfig() !== null && loadIdentity() !== null

/**
 * Keeps the online board in step with progress. When the board is switched on and this device has
 * joined, every progress change (here or in another tab), the window coming back online and every
 * join, rename or leave sends the finished items the server has not confirmed yet. Never throws and
 * never blocks rendering; mount it once (in the app shell).
 */
export function useBoardSync(): { status: SyncStatus } {
  const [status, setStatus] = useState<SyncStatus>(() => (joined() ? 'idle' : 'off'))

  useEffect(() => {
    let alive = true
    let unsubscribe: (() => void) | null = null

    /** `wake` ends the quiet time after a failure (the window came back online). */
    const kick = (wake = false) => {
      try {
        if (!joined()) {
          setStatus('off')
          return
        }
      } catch {
        setStatus('off')
        return
      }
      loadSync()
        .then((sync) => {
          if (!alive) return
          unsubscribe ??= sync.subscribeSync((s) => {
            if (alive) setStatus(s)
          })
          if (wake) sync.endBackOff()
          // The subscription shows "syncing"; the result covers a run that ends where the last one did.
          return sync.syncNow().then((s) => {
            if (alive) setStatus(s)
          })
        })
        .catch(() => {
          if (alive) setStatus('offline')
        })
    }
    const onChange = () => kick()
    const onOnline = () => kick(true)
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === PROGRESS_KEY || e.key === BOARD_STORAGE_KEY) kick()
    }

    window.addEventListener(PROGRESS_EVENT, onChange)
    window.addEventListener(BOARD_EVENT, onChange)
    window.addEventListener('online', onOnline)
    window.addEventListener('storage', onStorage)
    kick()
    return () => {
      alive = false
      unsubscribe?.()
      window.removeEventListener(PROGRESS_EVENT, onChange)
      window.removeEventListener(BOARD_EVENT, onChange)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return { status }
}
