/**
 * Draws a shortcut the way the host's OS does (Macpardy `ShortcutFormatter`): menu glyphs on
 * macOS (`⇧⌘B`), `Ctrl+Shift+B` text on Windows and Linux.
 */
import { platformKeys, type AppShortcut, type ShortcutKey, type ShortcutModifier } from './catalog'

const MAC_KEYS: Readonly<Record<string, string>> = {
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
  escape: '⎋',
  return: '↩',
  delete: '⌫',
  tab: '⇥',
  space: 'Space',
  f11: 'F11',
  '-': '−',
}

const OTHER_KEYS: Readonly<Record<string, string>> = {
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
  escape: 'Esc',
  return: 'Enter',
  delete: 'Backspace',
  tab: 'Tab',
  space: 'Space',
  f11: 'F11',
}

export function keyGlyph(key: ShortcutKey, isMac: boolean): string {
  return (isMac ? MAC_KEYS : OTHER_KEYS)[key] ?? key.toUpperCase()
}

export function formatShortcutKeys(
  key: ShortcutKey,
  modifiers: readonly ShortcutModifier[],
  isMac: boolean,
): string {
  const has = (modifier: ShortcutModifier) => modifiers.includes(modifier)
  if (isMac) {
    // macOS order: control, option, shift, command.
    const glyphs = [
      has('control') ? '⌃' : '',
      has('option') ? '⌥' : '',
      has('shift') ? '⇧' : '',
      has('command') ? '⌘' : '',
    ]
    return glyphs.join('') + keyGlyph(key, true)
  }
  const parts = [
    has('command') || has('control') ? 'Ctrl' : undefined,
    has('option') ? 'Alt' : undefined,
    has('shift') ? 'Shift' : undefined,
    keyGlyph(key, false),
  ]
  return parts.filter((part) => part !== undefined).join('+')
}

/** The shortcut as menus draw it: `⇧⌘B` on macOS, `Ctrl+Shift+B` elsewhere. */
export function formatShortcut(id: AppShortcut, isMac: boolean): string {
  const definition = platformKeys(id, isMac)
  return formatShortcutKeys(definition.key, definition.modifiers, isMac)
}

const ACCELERATOR_KEYS: Readonly<Record<string, string>> = {
  left: 'Left',
  right: 'Right',
  up: 'Up',
  down: 'Down',
  escape: 'Escape',
  return: 'Return',
  delete: 'Backspace',
  tab: 'Tab',
  space: 'Space',
  f11: 'F11',
  '+': 'Plus',
}

/**
 * An Electron accelerator string for this platform: `Cmd+Shift+B` on macOS, `Ctrl+Shift+B`
 * elsewhere (Windows and Linux full screen is F11).
 */
export function accelerator(id: AppShortcut, isMac: boolean): string {
  const definition = platformKeys(id, isMac)
  const has = (modifier: ShortcutModifier) => definition.modifiers.includes(modifier)
  const parts = [
    has('command') ? (isMac ? 'Cmd' : 'Ctrl') : undefined,
    has('control') && isMac ? 'Ctrl' : undefined,
    has('option') ? 'Alt' : undefined,
    has('shift') ? 'Shift' : undefined,
    ACCELERATOR_KEYS[definition.key] ?? definition.key.toUpperCase(),
  ]
  return parts.filter((part) => part !== undefined).join('+')
}
