// The window's view of the app (PORTING.md §3.1): the latest `AppView` main sent, and a way to
// send intents. Windows never change game state themselves.
import { useSyncExternalStore } from 'react'
import type { AppIntent, AppView } from '../../shared/ipc'

let current: AppView | undefined
const listeners = new Set<() => void>()
let connected = false

function connect(): void {
  if (connected) return
  connected = true
  window.openpardy.app.subscribe((view) => {
    current = view
    for (const listener of listeners) listener()
  })
}

function subscribe(listener: () => void): () => void {
  connect()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getSnapshot = (): AppView | undefined => current

/** The latest view, or undefined until main has sent the first one. */
export function useAppView(): AppView | undefined {
  return useSyncExternalStore(subscribe, getSnapshot)
}

/** Sends an intent to main. */
export function send(intent: AppIntent): void {
  window.openpardy.app.send(intent)
}

/** True on macOS, where shortcuts use ⌘ instead of Ctrl. */
export const isMac = window.openpardy.platform === 'darwin'
