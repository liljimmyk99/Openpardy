// In-window keyboard shortcuts from the catalog (core/shortcuts/catalog.ts). The app menu owns
// almost every shortcut (main/menu/applicationMenu.ts); this is for the few that belong to a
// window's own buttons, like the editor's ⌘S. A key handled here is `preventDefault`ed, so the
// menu doesn't run it a second time.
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

export interface ShortcutOptions {
  /**
   * Shortcuts that also fire while typing in a field (the editor's ⌘S, ⌘Z and ⇧⌘Z). They take
   * the key from the field, so the field's own text undo doesn't run as well.
   */
  readonly inEditable?: readonly AppShortcut[]
}

export function useShortcuts(handlers: ShortcutHandlers, options: ShortcutOptions = {}): void {
  const logger = useLog()
  const inEditable = useRef(options.inEditable ?? [])
  useEffect(() => {
    inEditable.current = options.inEditable ?? []
  })
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const typing = isEditable(event.target)
      for (const id of ALL_SHORTCUTS) {
        const handler = latest.current[id]
        if (handler === undefined || !matchesShortcut(id, event, isMac)) continue
        if (typing && !inEditable.current.includes(id)) continue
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
