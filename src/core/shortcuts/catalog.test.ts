import { describe, expect, it } from 'vitest'
import en from '../../../locales/en.json'
import {
  ALL_SHORTCUTS,
  SHORTCUT_AREA_ORDER,
  SHORTCUTS,
  isPlainKey,
  matchesShortcut,
  platformKeys,
  shortcutAreaTitleKey,
  shortcutGroups,
  type KeyPress,
  type ShortcutDefinition,
} from './catalog'
import { formatShortcut } from './formatter'

const catalog: Readonly<Record<string, string>> = en
const combo = (definition: ShortcutDefinition) =>
  `${[...definition.modifiers].sort().join('+')}+${definition.key}`

const press = (key: string, mods: Partial<Omit<KeyPress, 'key'>> = {}): KeyPress => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
})

describe('shortcut catalog (ShortcutCatalogTests)', () => {
  it('gives no two shortcuts the same key combination', () => {
    const seen = new Map<string, string>()
    for (const id of ALL_SHORTCUTS) {
      const key = combo(SHORTCUTS[id])
      expect(seen.get(key), `${id} and ${seen.get(key) ?? ''} share ${key}`).toBeUndefined()
      seen.set(key, id)
    }
  })

  it('gives no two shortcuts the same keys on Windows and Linux either', () => {
    const seen = new Map<string, string>()
    for (const id of ALL_SHORTCUTS) {
      const keys = platformKeys(id, false)
      // `command` and `control` are both Ctrl off macOS.
      const mods = new Set(keys.modifiers.map((mod) => (mod === 'control' ? 'command' : mod)))
      const key = `${[...mods].sort().join('+')}+${keys.key}`
      expect(seen.get(key), `${id} and ${seen.get(key) ?? ''} share ${key}`).toBeUndefined()
      seen.set(key, id)
    }
  })

  it('never claims a reserved system combination for an app shortcut', () => {
    const reserved = ['q', 'h', 'm', 'w', ',', 'z', 'c', 'v', 'x', 'a'].map(
      (key) => `command+${key}`,
    )
    reserved.push('command+shift+z', 'command+control+f')
    for (const id of ALL_SHORTCUTS) {
      const definition: ShortcutDefinition = SHORTCUTS[id]
      if (definition.systemProvided === true) continue
      expect(reserved, id).not.toContain(combo(definition))
    }
  })

  it('has every title and area title localized', () => {
    for (const id of ALL_SHORTCUTS) expect(catalog[SHORTCUTS[id].titleKey], id).toBeDefined()
    for (const area of SHORTCUT_AREA_ORDER) {
      expect(catalog[shortcutAreaTitleKey(area)], area).toBeDefined()
    }
  })

  it('draws glyphs with ordered modifiers and arrow names', () => {
    expect(formatShortcut('buzzers', true)).toBe('⇧⌘B')
    expect(formatShortcut('nextRound', true)).toBe('⌘→')
    expect(formatShortcut('resetTimer', true)).toBe('⌘←')
    expect(formatShortcut('toggleTimer', true)).toBe('⌘T')
    expect(formatShortcut('showLogs', true)).toBe('⌥⌘L')
    expect(formatShortcut('joinScreen', true)).toBe('⌘J')
  })

  it('does not mark app-owned shortcuts as system provided', () => {
    for (const id of [
      'saveGame',
      'newBoard',
      'toggleTimer',
      'keyboardShortcuts',
      'showLogs',
    ] as const) {
      expect((SHORTCUTS[id] as ShortcutDefinition).systemProvided).toBeUndefined()
    }
    expect(SHORTCUTS.settings.systemProvided).toBe(true)
  })

  it('groups cover every shortcut once, in display order', () => {
    const groups = shortcutGroups()
    const all = groups.flatMap((group) => group.shortcuts)
    expect(all).toHaveLength(ALL_SHORTCUTS.length)
    expect(new Set(all)).toEqual(new Set(ALL_SHORTCUTS))
    expect(groups.every((group) => group.shortcuts.length > 0)).toBe(true)
    const order = groups.map((group) => SHORTCUT_AREA_ORDER.indexOf(group.area))
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
})

describe('matchesShortcut', () => {
  it('uses ⌘ on macOS and Ctrl elsewhere', () => {
    expect(matchesShortcut('revealAnswer', press('r', { metaKey: true }), true)).toBe(true)
    expect(matchesShortcut('revealAnswer', press('r', { ctrlKey: true }), true)).toBe(false)
    expect(matchesShortcut('revealAnswer', press('r', { ctrlKey: true }), false)).toBe(true)
    expect(matchesShortcut('revealAnswer', press('r', { metaKey: true }), false)).toBe(false)
  })

  it('needs the exact modifiers', () => {
    expect(
      matchesShortcut('returnToBoard', press('b', { metaKey: true, shiftKey: true }), true),
    ).toBe(false)
    expect(matchesShortcut('buzzers', press('B', { metaKey: true, shiftKey: true }), true)).toBe(
      true,
    )
    expect(matchesShortcut('revealAnswer', press('r'), true)).toBe(false)
  })

  it('matches arrows, minus and plus (with or without Shift, or as =)', () => {
    expect(matchesShortcut('nextRound', press('ArrowRight', { metaKey: true }), true)).toBe(true)
    expect(matchesShortcut('resetTimer', press('ArrowLeft', { ctrlKey: true }), false)).toBe(true)
    expect(matchesShortcut('timerMinus5', press('-', { metaKey: true }), true)).toBe(true)
    expect(matchesShortcut('timerPlus5', press('+', { metaKey: true, shiftKey: true }), true)).toBe(
      true,
    )
    expect(matchesShortcut('timerPlus5', press('=', { metaKey: true }), true)).toBe(true)
  })

  it('matches F11 for full screen off macOS', () => {
    expect(matchesShortcut('fullScreen', press('F11'), false)).toBe(true)
    expect(matchesShortcut('fullScreen', press('f', { metaKey: true, ctrlKey: true }), true)).toBe(
      true,
    )
  })

  it('tells plain keys apart', () => {
    expect(isPlainKey(press('ArrowUp'))).toBe(true)
    expect(isPlainKey(press('ArrowUp', { shiftKey: true }))).toBe(false)
  })
})
