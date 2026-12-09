import { describe, expect, it } from 'vitest'
import { commandAvailability } from '../game/commandAvailability'
import { testTranslate } from '../game/testing'
import { ALL_PHASES, type GamePhase } from '../model/phase'
import { ALL_SHORTCUTS, SHORTCUTS, type ShortcutDefinition } from '../shortcuts/catalog'
import {
  allMenuItems,
  buildMenuModel,
  findMenuItem,
  type MenuModelInput,
  type MenuSpec,
} from './menuModel'

const input = (overrides: Partial<MenuModelInput> = {}): MenuModelInput => ({
  isMac: true,
  t: testTranslate,
  availability: commandAvailability({ phase: 'board', hasSelectedGame: true }),
  timerRunning: false,
  joinScreenOnDisplay: false,
  walkthroughAvailable: false,
  recentFileNames: [],
  undo: { canUndo: false, canRedo: false },
  windows: [],
  logsAvailable: false,
  ...overrides,
})

const enabled = (menus: readonly MenuSpec[], id: string) => findMenuItem(menus, id)?.enabled
const title = (menus: readonly MenuSpec[], id: string) => findMenuItem(menus, id)?.title

const forPhase = (phase: GamePhase, hasSelectedGame = true, buzzersEnabled = true) =>
  buildMenuModel(
    input({ availability: commandAvailability({ phase, hasSelectedGame, buzzersEnabled }) }),
  )

describe('buildMenuModel', () => {
  it('orders the menus like Macpardy, with the app menu only on macOS', () => {
    expect(buildMenuModel(input()).map((menu) => menu.id)).toEqual([
      'app',
      'file',
      'edit',
      'view',
      'game',
      'window',
      'help',
    ])
    expect(buildMenuModel(input({ isMac: false })).map((menu) => menu.id)).toEqual([
      'file',
      'edit',
      'view',
      'game',
      'window',
      'help',
    ])
  })

  it('puts Settings in the app menu on macOS and in Edit elsewhere', () => {
    const mac = buildMenuModel(input())
    const other = buildMenuModel(input({ isMac: false }))
    const settingsMenu = (menus: MenuSpec[]) =>
      menus.find((menu) =>
        menu.items.some((item) => item.kind === 'command' && item.id === 'app.settings'),
      )?.id
    expect(settingsMenu(mac)).toBe('app')
    expect(settingsMenu(other)).toBe('edit')
  })

  it('always lists the Game items and enables them from command availability', () => {
    for (const phase of ALL_PHASES) {
      for (const hasGame of [true, false]) {
        for (const buzzers of [true, false]) {
          const can = commandAvailability({
            phase,
            hasSelectedGame: hasGame,
            buzzersEnabled: buzzers,
          })
          const menus = forPhase(phase, hasGame, buzzers)
          expect(enabled(menus, 'game.returnToBoard')).toBe(can.canReturnToBoard)
          expect(enabled(menus, 'game.nextRound')).toBe(can.canAdvanceRound)
          expect(enabled(menus, 'game.finalOpenpardy')).toBe(can.canGoToFinal)
          expect(enabled(menus, 'game.revealAnswer')).toBe(can.canRevealAnswer)
          for (const id of ['toggleTimer', 'resetTimer', 'timerMinus5', 'timerPlus5']) {
            expect(enabled(menus, `game.${id}`)).toBe(can.canControlTimer)
          }
          expect(enabled(menus, 'game.showDisplay')).toBe(true)
          expect(enabled(menus, 'game.buzzers')).toBe(can.canOpenBuzzers)
          expect(enabled(menus, 'game.joinScreen')).toBe(can.canShowJoinScreen)
        }
      }
    }
  })

  it('greys out everything but Show Display before a game is picked', () => {
    const menus = forPhase('setup', false)
    const game = menus.find((menu) => menu.id === 'game')
    const items = game?.items ?? []
    expect(items.filter((item) => item.kind === 'command' && item.enabled).length).toBe(1)
    expect(enabled(menus, 'game.showDisplay')).toBe(true)
  })

  it('names the timer and join screen items after what they will do', () => {
    expect(title(buildMenuModel(input()), 'game.toggleTimer')).toBe('Start Timer')
    expect(title(buildMenuModel(input({ timerRunning: true })), 'game.toggleTimer')).toBe(
      'Pause Timer',
    )
    expect(title(buildMenuModel(input()), 'game.joinScreen')).toBe('Show Join Screen on Display')
    expect(title(buildMenuModel(input({ joinScreenOnDisplay: true })), 'game.joinScreen')).toBe(
      'Hide Join Screen',
    )
  })

  it('shows a disabled "No Recent Boards" when the list is empty', () => {
    const menus = buildMenuModel(input())
    expect(title(menus, 'file.noRecentBoards')).toBe('No Recent Boards')
    expect(enabled(menus, 'file.noRecentBoards')).toBe(false)
    expect(findMenuItem(menus, 'file.clearRecents')).toBeUndefined()
  })

  it('lists recent boards newest first with Clear Menu at the bottom', () => {
    const menus = buildMenuModel(
      input({
        recentFileNames: [
          { path: '/b/Newest.json', name: 'Newest.json' },
          { path: '/a/Older.openpardy', name: 'Older.openpardy' },
        ],
      }),
    )
    const submenu = allMenuItems(menus).find(
      (item) => item.kind === 'submenu' && item.id === 'file.openRecent',
    )
    expect(submenu?.kind).toBe('submenu')
    if (submenu?.kind !== 'submenu') return
    const kinds = submenu.items.map((item) => (item.kind === 'command' ? item.title : item.kind))
    expect(kinds).toEqual(['Newest.json', 'Older.openpardy', 'separator', 'Clear Menu'])
    expect(findMenuItem(menus, 'file.recent.0')?.command).toEqual({
      type: 'openRecent',
      path: '/b/Newest.json',
    })
  })

  it('names Undo and Redo after the focused window’s step', () => {
    const none = buildMenuModel(input())
    expect(title(none, 'edit.undo')).toBe('Undo')
    expect(enabled(none, 'edit.undo')).toBe(false)
    const named = buildMenuModel(
      input({
        undo: { canUndo: true, canRedo: true, undoName: 'Award Points', redoName: 'Edit Clue' },
      }),
    )
    expect(title(named, 'edit.undo')).toBe('Undo Award Points')
    expect(title(named, 'edit.redo')).toBe('Redo Edit Clue')
    expect(enabled(named, 'edit.redo')).toBe(true)
  })

  it('lists open windows in the Window menu with the focused one checked', () => {
    const menus = buildMenuModel(
      input({
        isMac: false,
        windows: [
          { index: 0, id: 7, title: 'Openpardy', isFocused: false, isMinimized: false },
          { index: 1, id: 9, title: 'Display', isFocused: true, isMinimized: true },
        ],
      }),
    )
    expect(findMenuItem(menus, 'window.focus.0')?.checked).toBe(false)
    expect(findMenuItem(menus, 'window.focus.1')).toMatchObject({
      title: 'Display',
      checked: true,
      command: { type: 'focusWindow', windowId: 9 },
    })
  })

  it('leaves the window list to macOS', () => {
    const menus = buildMenuModel(
      input({
        windows: [{ index: 0, id: 7, title: 'Openpardy', isFocused: true, isMinimized: false }],
      }),
    )
    expect(findMenuItem(menus, 'window.focus.0')).toBeUndefined()
  })

  it('offers Show Walkthrough only on the launch screen and Show Logs only when it exists', () => {
    expect(enabled(buildMenuModel(input()), 'help.showWalkthrough')).toBe(false)
    expect(
      enabled(buildMenuModel(input({ walkthroughAvailable: true })), 'help.showWalkthrough'),
    ).toBe(true)
    expect(enabled(buildMenuModel(input()), 'help.showLogs')).toBe(false)
    expect(enabled(buildMenuModel(input()), 'help.keyboardShortcuts')).toBe(true)
  })

  it('binds every catalog shortcut once, except the editor’s own ⌘S', () => {
    for (const isMac of [true, false]) {
      const menus = buildMenuModel(input({ isMac }))
      const used = allMenuItems(menus).flatMap((item) =>
        (item.kind === 'command' || item.kind === 'role') && item.shortcut !== undefined
          ? [item.shortcut]
          : [],
      )
      expect(new Set(used).size, 'a shortcut is bound twice').toBe(used.length)
      const expected = ALL_SHORTCUTS.filter((id) => id !== 'saveGame')
      expect(new Set(used)).toEqual(new Set(expected))
      // The catalog marks the system ones; they're roles or Edit items here.
      for (const id of used) {
        expect((SHORTCUTS[id] as ShortcutDefinition).area).not.toBe('editor')
      }
    }
  })
})
