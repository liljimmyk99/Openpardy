// In-window keyboard shortcuts from the catalog (core/shortcuts/catalog.ts). The app menu
// takes these over in #8; until then each window handles its own keys.
import { useEffect, useRef } from 'react'
import { matchesShortcut, ALL_SHORTCUTS, type AppShortcut } from '../../core/shortcuts/catalog'
import { formatShortcut } from '../../core/shortcuts/formatter'
import { useLog } from '../logging/LogContext'
import { isMac } from './useApp'

/** Actions by shortcut. Leave one out (or undefined) when it isn't available right now. */
export type ShortcutHandlers = Partial<Record<AppShortcut, (() => void) | undefined>>

/** True when typing in this element, where keys belong to the field. */
export function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

export function useShortcuts(handlers: ShortcutHandlers): void {
  const logger = useLog()
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditable(event.target)) return
      for (const id of ALL_SHORTCUTS) {
        const handler = latest.current[id]
        if (handler === undefined || !matchesShortcut(id, event, isMac)) continue
        event.preventDefault()
        logger.shortcut(formatShortcut(id, isMac), id)
        handler()
        return
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [logger])
}
