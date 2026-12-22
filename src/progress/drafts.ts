import { useCallback, useEffect, useRef, useState } from 'react'
import { loadProgress, saveProgress } from './store'

/**
 * unsaved writing is autosaved, not warned about. Each editor (the Story Lab, a lesson task,
 * a Fix challenge, a case story) keeps its text in the progress save under its own key, gets it
 * back on its next visit, and clears it on a pass or "Add to backlog".
 *
 * Draft writes do not announce a progress change: nothing else on the page shows drafts, so no
 * other component needs to render again.
 */
export type Draft = { story: string; criteria: string }

/** A pause in typing this long saves the drafts. Leaving the page or the editor saves at once. */
export const DRAFT_SAVE_MS = 300

export function loadDraft(key: string): Draft | undefined {
  return loadProgress().drafts[key]
}

function writeDrafts(changes: Record<string, Draft | null>): void {
  const p = loadProgress()
  const drafts = { ...p.drafts }
  for (const [key, d] of Object.entries(changes)) {
    if (d === null) delete drafts[key]
    else drafts[key] = d
  }
  saveProgress({ ...p, drafts })
}

const same = (a: Draft, b: Draft) => a.story === b.story && a.criteria === b.criteria

/**
 * Saves `drafts` (by key) after a pause in typing, on pagehide and when the editor unmounts. A draft
 * equal to its starting text in `defaults` is removed instead of stored. `clear(keys)` removes drafts
 * now (after a pass); the text on screen stays as it is.
 */
export function useDraftAutosave(
  drafts: Record<string, Draft>,
  defaults: Record<string, Draft>,
): { clear: (keys: string[]) => void } {
  const json = JSON.stringify(drafts)
  // What each key last held when it was saved, loaded or cleared. Only keys whose own text changes
  // are saved again, so a draft cleared on a pass stays cleared while another box on the page is
  // edited.
  const [loaded] = useState(() => Object.fromEntries(Object.entries(drafts).map(([key, d]) => [key, JSON.stringify(d)])))
  const seen = useRef<Record<string, string>>(loaded)
  const latest = useRef({ drafts, defaults })
  const pending = useRef<Record<string, Draft | null>>({})
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    latest.current = { drafts, defaults }
  })

  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    const changes = pending.current
    pending.current = {}
    if (Object.keys(changes).length > 0) writeDrafts(changes)
  }, [])

  useEffect(() => {
    const { drafts: now, defaults: start } = latest.current
    let changed = false
    for (const [key, d] of Object.entries(now)) {
      const value = JSON.stringify(d)
      if (seen.current[key] === value) continue
      seen.current[key] = value
      pending.current[key] = same(d, start[key] ?? { story: '', criteria: '' }) ? null : d
      changed = true
    }
    if (!changed) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, DRAFT_SAVE_MS)
  }, [json, flush])

  useEffect(() => {
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  const clear = useCallback(
    (keys: string[]) => {
      for (const key of keys) {
        delete pending.current[key]
        // The text on screen now counts as handled: it is saved again only after its own edit.
        const current = latest.current.drafts[key]
        if (current) seen.current[key] = JSON.stringify(current)
      }
      flush()
      writeDrafts(Object.fromEntries(keys.map((key) => [key, null])))
    },
    [flush],
  )

  return { clear }
}

/**
 * Drops saved drafts under `prefix` whose key is not in `valid`: a level, task, challenge or case
 * that was renamed or removed from the content would otherwise keep its draft forever. Each zone
 * prunes its own prefix when its page opens, so no zone's content has to load anywhere else.
 */
export function pruneDrafts(prefix: string, valid: readonly string[]): void {
  const p = loadProgress()
  const stale = Object.keys(p.drafts).filter((key) => key.startsWith(prefix) && !valid.includes(key))
  if (stale.length === 0) return
  writeDrafts(Object.fromEntries(stale.map((key) => [key, null])))
}

/** Prunes `prefix` once, when the page opens (see pruneDrafts). */
export function usePruneDrafts(prefix: string, valid: () => readonly string[]): void {
  const [list] = useState(valid)
  useEffect(() => {
    pruneDrafts(prefix, list)
  }, [prefix, list])
}
