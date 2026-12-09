// The Settings window's view of the settings (main's `SettingsHost`): the latest `SettingsView`
// main sent, and a way to send changes. The host token goes out but never comes back.
import { useSyncExternalStore } from 'react'
import type { SettingsIntent, SettingsView } from '../../shared/ipc'

let current: SettingsView | undefined
const listeners = new Set<() => void>()
let connected = false

function subscribe(listener: () => void): () => void {
  if (!connected) {
    connected = true
    window.openpardy.settings.subscribe((view) => {
      current = view
      for (const notify of listeners) notify()
    })
  }
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The latest settings, or undefined until main has sent them. */
export function useSettingsView(): SettingsView | undefined {
  return useSyncExternalStore(subscribe, () => current)
}

export function sendSettings(intent: SettingsIntent): void {
  window.openpardy.settings.send(intent)
}

/** Opens the Settings window, or brings it forward. */
export function openSettings(): void {
  window.openpardy.settings.open()
}
