/**
 * Every keyboard shortcut in the app, defined once (Macpardy `ShortcutCatalog`). Menus and
 * in-window key handlers read their key from here so two actions can't claim the same one.
 * `command` means ⌘ on macOS and Ctrl on Windows and Linux.
 */
import type { TranslationKey } from '../i18n/translator'

export type ShortcutArea =
  'start' | 'file' | 'edit' | 'game' | 'timer' | 'editor' | 'view' | 'window' | 'app' | 'help'

/** Order of the groups in the Keyboard Shortcuts window. */
export const SHORTCUT_AREA_ORDER: readonly ShortcutArea[] = [
  'start',
  'file',
  'edit',
  'game',
  'timer',
  'editor',
  'view',
  'window',
  'app',
  'help',
]

export function shortcutAreaTitleKey(area: ShortcutArea): TranslationKey {
  return `shortcuts.area.${area}` as TranslationKey
}

export type ShortcutModifier = 'control' | 'option' | 'shift' | 'command'

/** A printable key (`b`, `-`, `+`, `/`) or a named one. */
export type ShortcutKey =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'escape'
  | 'return'
  | 'delete'
  | 'tab'
  | 'space'
  | 'f11'
  | (string & {})

export interface ShortcutDefinition {
  readonly titleKey: TranslationKey
  readonly key: ShortcutKey
  readonly modifiers: readonly ShortcutModifier[]
  readonly area: ShortcutArea
  /** Provided by the OS / Electron's default roles; listed so the window is complete. */
  readonly systemProvided?: boolean
  /** The keys on Windows and Linux, when they differ from `command` → Ctrl (full screen: F11). */
  readonly otherPlatforms?: {
    readonly key: ShortcutKey
    readonly modifiers: readonly ShortcutModifier[]
  }
}

/** The key and modifiers a shortcut uses on this platform. */
export function platformKeys(
  id: AppShortcut,
  isMac: boolean,
): { readonly key: ShortcutKey; readonly modifiers: readonly ShortcutModifier[] } {
  const definition: ShortcutDefinition = SHORTCUTS[id]
  if (!isMac && definition.otherPlatforms !== undefined) return definition.otherPlatforms
  return { key: definition.key, modifiers: definition.modifiers }
}

const command: readonly ShortcutModifier[] = ['command']

export const SHORTCUTS = {
  // File
  newBoard: { titleKey: 'menu.file.new_board', key: 'n', modifiers: command, area: 'file' },
  importBoard: { titleKey: 'menu.file.import_board', key: 'o', modifiers: command, area: 'file' },
  // Editor
  saveGame: { titleKey: 'create.button.save_game', key: 's', modifiers: command, area: 'editor' },
  // Game
  returnToBoard: {
    titleKey: 'control.question.button.return_to_board',
    key: 'b',
    modifiers: command,
    area: 'game',
  },
  nextRound: {
    titleKey: 'control.board.button.next_round',
    key: 'right',
    modifiers: command,
    area: 'game',
  },
  finalOpenpardy: {
    titleKey: 'round.final_openpardy',
    key: 'f',
    modifiers: command,
    area: 'game',
  },
  revealAnswer: {
    titleKey: 'control.question.button.reveal_answer',
    key: 'r',
    modifiers: command,
    area: 'game',
  },
  showDisplay: {
    titleKey: 'control.toolbar.show_display',
    key: 'd',
    modifiers: command,
    area: 'game',
  },
  buzzers: {
    titleKey: 'menu.game.buzzers',
    key: 'b',
    modifiers: ['command', 'shift'],
    area: 'game',
  },
  joinScreen: { titleKey: 'menu.game.join_screen', key: 'j', modifiers: command, area: 'game' },
  // Timer
  toggleTimer: { titleKey: 'menu.game.timer.toggle', key: 't', modifiers: command, area: 'timer' },
  resetTimer: {
    titleKey: 'menu.game.timer.reset',
    key: 'left',
    modifiers: command,
    area: 'timer',
  },
  timerMinus5: {
    titleKey: 'menu.game.timer.minus_5',
    key: '-',
    modifiers: command,
    area: 'timer',
  },
  timerPlus5: { titleKey: 'menu.game.timer.plus_5', key: '+', modifiers: command, area: 'timer' },
  // Provided by the OS; listed so the Keyboard Shortcuts window is complete.
  settings: {
    titleKey: 'menu.app.settings',
    key: ',',
    modifiers: command,
    area: 'app',
    systemProvided: true,
  },
  undo: {
    titleKey: 'menu.edit.undo',
    key: 'z',
    modifiers: command,
    area: 'edit',
    systemProvided: true,
  },
  redo: {
    titleKey: 'menu.edit.redo',
    key: 'z',
    modifiers: ['command', 'shift'],
    area: 'edit',
    systemProvided: true,
  },
  fullScreen: {
    titleKey: 'menu.view.full_screen',
    key: 'f',
    modifiers: ['command', 'control'],
    area: 'view',
    systemProvided: true,
    otherPlatforms: { key: 'f11', modifiers: [] },
  },
  closeWindow: {
    titleKey: 'menu.window.close',
    key: 'w',
    modifiers: command,
    area: 'window',
    systemProvided: true,
  },
  minimize: {
    titleKey: 'menu.window.minimize',
    key: 'm',
    modifiers: command,
    area: 'window',
    systemProvided: true,
  },
  // Help
  keyboardShortcuts: {
    titleKey: 'menu.help.keyboard_shortcuts',
    key: '/',
    modifiers: command,
    area: 'help',
  },
  showLogs: {
    titleKey: 'menu.help.show_logs',
    key: 'l',
    modifiers: ['command', 'option'],
    area: 'help',
  },
} as const satisfies Record<string, ShortcutDefinition>

export type AppShortcut = keyof typeof SHORTCUTS

export const ALL_SHORTCUTS = Object.keys(SHORTCUTS) as AppShortcut[]

export function shortcut(id: AppShortcut): ShortcutDefinition {
  return SHORTCUTS[id]
}

export interface ShortcutGroup {
  readonly area: ShortcutArea
  readonly shortcuts: readonly AppShortcut[]
}

/** The catalog grouped by area, in display order, without empty groups. */
export function shortcutGroups(): ShortcutGroup[] {
  return SHORTCUT_AREA_ORDER.flatMap((area) => {
    const shortcuts = ALL_SHORTCUTS.filter((id) => SHORTCUTS[id].area === area)
    return shortcuts.length === 0 ? [] : [{ area, shortcuts }]
  })
}

/** The fields of a DOM `KeyboardEvent` the matcher reads. */
export interface KeyPress {
  readonly key: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
}

const NAMED_KEYS: Readonly<Record<string, string>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Escape: 'escape',
  Enter: 'return',
  Backspace: 'delete',
  Tab: 'tab',
  ' ': 'space',
  F11: 'f11',
}

/** The catalog key a DOM `KeyboardEvent.key` stands for (`ArrowLeft` → `left`, `B` → `b`). */
export function keyFromEvent(key: string): string {
  return NAMED_KEYS[key] ?? key.toLowerCase()
}

/**
 * Whether a key press triggers a shortcut. `command` is ⌘ on macOS and Ctrl elsewhere.
 * `+` also matches `=` (the same physical key) and ignores Shift, which typing `+` needs.
 */
export function matchesShortcut(id: AppShortcut, press: KeyPress, isMac: boolean): boolean {
  const definition = platformKeys(id, isMac)
  const key = keyFromEvent(press.key)
  const isPlus = definition.key === '+'
  if (isPlus ? key !== '+' && key !== '=' : key !== definition.key) return false
  const wants = new Set(definition.modifiers)
  const commandHeld = isMac ? press.metaKey : press.ctrlKey
  const controlHeld = isMac ? press.ctrlKey : false
  if (commandHeld !== wants.has('command')) return false
  if (isMac && controlHeld !== wants.has('control')) return false
  if (!isMac && press.metaKey) return false
  if (press.altKey !== wants.has('option')) return false
  if (!isPlus && press.shiftKey !== wants.has('shift')) return false
  return true
}

/** True when no modifier is held: the board's plain arrow / Return / Space keys. */
export function isPlainKey(press: KeyPress): boolean {
  return !press.metaKey && !press.ctrlKey && !press.altKey && !press.shiftKey
}
