// The application menu and the macOS Dock menu (PORTING.md §5): built from `core/menu` and the
// shortcut catalog, rebuilt whenever the game, the recent boards, the windows or the editor's
// undo steps change. Menu items carry out their commands here, in main, so the shortcuts work
// whichever window has focus (as Macpardy's `.commands` do).

import path from 'node:path'
import {
  app,
  BrowserWindow,
  Menu,
  type KeyboardEvent as ElectronKeyboardEvent,
  type MenuItemConstructorOptions,
} from 'electron'
import {
  buildMenuModel,
  type GameMenuAction,
  type MenuCommand,
  type MenuItemSpec,
  type MenuModelInput,
  type MenuSpec,
  type UndoMenuState,
} from '../../core/menu/menuModel'
import type { AppShortcut } from '../../core/shortcuts/catalog'
import { accelerator, formatShortcut } from '../../core/shortcuts/formatter'
import { dockMenuEntries, type WindowEntry } from '../../core/windows/dockMenuEntries'
import {
  IpcChannel,
  type AppIntent,
  type UndoMenuStateView,
  type WindowMenuCommand,
} from '../../shared/ipc'
import type { BoardOpenCoordinator } from '../boards/BoardOpenCoordinator'
import type { RecentBoards } from '../boards/RecentBoards'
import type { GameHost } from '../game/GameHost'
import { t } from '../i18n'
import { errorText } from '../ipc/loadProblems'
import { AppLogger } from '../logging/AppLogger'
import type { WindowManager } from '../windows/WindowManager'

export interface AppMenuDeps {
  readonly host: GameHost
  readonly windows: WindowManager
  readonly recents: RecentBoards
  readonly coordinator: BoardOpenCoordinator
  /** File ▸ New Board: the board editor with a new board (Macpardy opens the editor window). */
  readonly newBoard: () => void
  readonly isMac: boolean
}

export interface AppMenu {
  /** The editor's Undo / Redo steps, for Edit ▸ Undo / Redo while it has focus. */
  setEditorUndo(state: UndoMenuStateView): void
}

const log = AppLogger.control

/** The intent each Game menu item sends, given the current view. */
function gameIntent(action: GameMenuAction, joinScreenOnDisplay: boolean): AppIntent | undefined {
  switch (action) {
    case 'returnToBoard':
      return { type: 'showBoard' }
    case 'nextRound':
      return { type: 'advanceRound' }
    case 'finalOpenpardy':
      return { type: 'showFinalOpenpardy' }
    case 'revealAnswer':
      return { type: 'revealAnswer' }
    case 'toggleTimer':
      return { type: 'toggleTimer' }
    case 'resetTimer':
      return { type: 'resetTimer' }
    case 'timerMinus5':
      return { type: 'addTimerSeconds', seconds: -5 }
    case 'timerPlus5':
      return { type: 'addTimerSeconds', seconds: 5 }
    case 'showDisplay':
      return { type: 'showDisplay' }
    case 'joinScreen':
      return { type: 'buzzerSetJoinScreen', visible: !joinScreenOnDisplay }
    case 'buzzers':
      return undefined
  }
}

export function installAppMenu(deps: AppMenuDeps): AppMenu {
  const { host, windows, recents, coordinator, isMac } = deps
  let editorUndo: UndoMenuStateView = { canUndo: false, canRedo: false }
  let lastMenu = ''
  let lastDock = ''
  let scheduled = false

  const send = (contents: Electron.WebContents | undefined, command: WindowMenuCommand) => {
    if (contents && !contents.isDestroyed()) contents.send(IpcChannel.menuCommand, command)
  }

  const dispatch = (intent: AppIntent) => {
    host.dispatch(intent).catch((error: unknown) => {
      log.error(`Menu intent ${intent.type} failed: ${errorText(error)}`)
    })
  }

  const windowEntries = (): WindowEntry[] => {
    const focused = BrowserWindow.getFocusedWindow()
    const all = [...BrowserWindow.getAllWindows()].sort((a, b) => a.id - b.id)
    return dockMenuEntries(
      all.map((window) => ({
        id: window.id,
        title: window.getTitle(),
        isVisible: window.isVisible(),
        isMinimized: window.isMinimized(),
        isFocused: window === focused,
        // Only the app's own windows are listed; dialogs aren't BrowserWindows of ours.
        isPanel: windows.kindOf(window.webContents) === undefined,
      })),
    )
  }

  const undoState = (): UndoMenuState => {
    const game = host.view().game
    switch (windows.focusedKind()) {
      case 'control':
        return {
          canUndo: game.canUndoScore,
          canRedo: game.canRedoScore,
          undoName: game.undoScoreName,
          redoName: game.redoScoreName,
        }
      case 'editor':
        return editorUndo
      case undefined:
        return { canUndo: false, canRedo: false }
      default:
        // Settings and the other windows: the focused text field's own undo.
        return { canUndo: true, canRedo: true }
    }
  }

  const modelInput = (): MenuModelInput => {
    const view = host.view()
    return {
      isMac,
      t,
      availability: view.availability,
      timerRunning: view.game.timer.running,
      joinScreenOnDisplay: view.buzzer.isJoinScreenOnDisplay,
      walkthroughAvailable: !view.hasSelectedGame,
      recentFileNames: recents.paths.map((entry) => ({ path: entry, name: path.basename(entry) })),
      undo: undoState(),
      windows: windowEntries(),
      logsAvailable: false,
    }
  }

  const focusWindow = (windowId: number) => {
    const window = BrowserWindow.fromId(windowId)
    if (!window || window.isDestroyed()) return
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
    log.debug(`nav: ${window.getTitle()} window brought forward from the window list`)
  }

  const undoOrRedo = (which: 'undo' | 'redo') => {
    const kind = windows.focusedKind()
    const focused = BrowserWindow.getFocusedWindow()
    if (kind === 'control' || kind === 'editor') {
      // The window knows whether a text field has focus (Control) or keeps its own steps.
      send(focused?.webContents, { type: which })
    } else if (focused) {
      if (which === 'undo') focused.webContents.undo()
      else focused.webContents.redo()
    }
  }

  const run = (command: MenuCommand) => {
    switch (command.type) {
      case 'newBoard':
        deps.newBoard()
        return
      case 'importBoard':
        windows.show('control')
        void coordinator.requestImport()
        return
      case 'openRecent':
        windows.show('control')
        coordinator.open(command.path)
        return
      case 'clearRecents':
        void recents.clear()
        return
      case 'undo':
      case 'redo':
        undoOrRedo(command.type)
        return
      case 'settings':
        windows.show('settings')
        return
      case 'game': {
        if (command.action === 'buzzers') {
          send(windows.show('control').webContents, { type: 'toggleBuzzers' })
          return
        }
        const intent = gameIntent(command.action, host.view().buzzer.isJoinScreenOnDisplay)
        if (intent !== undefined) dispatch(intent)
        return
      }
      case 'focusWindow':
        focusWindow(command.windowId)
        return
      case 'showWalkthrough':
        windows.show('control')
        dispatch({ type: 'requestWalkthrough' })
        return
      case 'keyboardShortcuts':
        windows.show('shortcuts')
        return
      case 'showLogs':
        // The Logs window comes with #9; the item stays disabled until then.
        return
    }
  }

  /** `menu: Game › Reveal Answer`, or `shortcut: ⌘R Game › Reveal Answer` from the keyboard. */
  const logChoice = (
    menuTitle: string,
    item: Extract<MenuItemSpec, { kind: 'command' }>,
    // Missing when a script clicks the item (`MenuItem.click()`), as the e2e tests do.
    event: ElectronKeyboardEvent | undefined,
  ) => {
    // Recent boards are logged by file name only, which is what the item shows.
    const where = `${menuTitle} › ${item.title}`
    if (event?.triggeredByAccelerator === true && item.shortcut !== undefined) {
      log.shortcut(formatShortcut(item.shortcut, isMac), where)
    } else {
      log.menu(where)
    }
  }

  const keys = (shortcut: AppShortcut | undefined) =>
    shortcut === undefined ? {} : { accelerator: accelerator(shortcut, isMac) }

  const template = (menus: readonly MenuSpec[]): MenuItemConstructorOptions[] => {
    const convert = (menuTitle: string, item: MenuItemSpec): MenuItemConstructorOptions => {
      switch (item.kind) {
        case 'separator':
          return { type: 'separator' }
        case 'role':
          return { role: item.role, ...keys(item.shortcut) }
        case 'submenu':
          return {
            id: item.id,
            label: item.title,
            submenu: item.items.map((child) => convert(`${menuTitle} › ${item.title}`, child)),
          }
        case 'command':
          return {
            id: item.id,
            label: item.title,
            enabled: item.enabled,
            ...keys(item.shortcut),
            ...(item.checked === undefined ? {} : { type: 'checkbox', checked: item.checked }),
            click: (_menuItem, _window, event: ElectronKeyboardEvent | undefined) => {
              logChoice(menuTitle, item, event)
              run(item.command)
            },
          }
      }
    }
    return menus.map((menu) => ({
      label: menu.title,
      // On macOS the windowMenu role adds the window list and the help role the search field.
      ...(menu.role === 'windowMenu' || menu.role === 'help' ? { role: menu.role } : {}),
      submenu: menu.items.map((item) => convert(menu.title, item)),
    }))
  }

  const rebuild = () => {
    scheduled = false
    const model = buildMenuModel(modelInput())
    const key = JSON.stringify(model)
    if (key !== lastMenu) {
      lastMenu = key
      Menu.setApplicationMenu(Menu.buildFromTemplate(template(model)))
    }
    if (isMac) rebuildDock()
  }

  // The Dock menu: every open window, the focused one checked (Macpardy `applicationDockMenu`).
  const rebuildDock = () => {
    const entries = windowEntries()
    const key = JSON.stringify(entries)
    if (key === lastDock) return
    lastDock = key
    app.dock?.setMenu(
      Menu.buildFromTemplate(
        entries.map((entry) => ({
          label: entry.title,
          type: 'checkbox',
          checked: entry.isFocused,
          click: () => {
            log.menu(`Dock › ${entry.title}`)
            focusWindow(entry.id)
          },
        })),
      ),
    )
  }

  /** Coalesces bursts of changes (a phase change also moves focus) into one rebuild. */
  const schedule = () => {
    if (scheduled) return
    scheduled = true
    setImmediate(rebuild)
  }

  host.subscribe(schedule)
  windows.onWindowsChanged(schedule)
  recents.onChange(schedule)
  rebuild()

  return {
    setEditorUndo(state) {
      editorUndo = state
      schedule()
    },
  }
}
