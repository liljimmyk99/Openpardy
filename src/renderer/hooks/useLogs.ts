// The Logs window's copy of the live log (main's `LogCenter`): a snapshot when it subscribes,
// then each batch of new lines, capped at the same 5,000 lines main keeps. Not game state, so
// keeping it here doesn't break the one-owner rule.
import { useSyncExternalStore } from 'react'
import type { LogLine } from '../../shared/ipc'

export const LIVE_LOG_CAPACITY = 5_000

let current: readonly LogLine[] = []
const listeners = new Set<() => void>()
let connected = false

function subscribe(listener: () => void): () => void {
  if (!connected) {
    connected = true
    window.openpardy.logs.subscribe((update) => {
      const lines = update.type === 'snapshot' ? update.lines : [...current, ...update.lines]
      current = lines.length > LIVE_LOG_CAPACITY ? lines.slice(-LIVE_LOG_CAPACITY) : lines
      for (const notify of listeners) notify()
    })
  }
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The live log, oldest first. Empty until main sends its snapshot. */
export function useLiveLogs(): readonly LogLine[] {
  return useSyncExternalStore(subscribe, () => current)
}
