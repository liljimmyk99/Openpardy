// The application menu as plain data (Macpardy `FileCommands`, `GameCommands`, `HelpCommands`
// and the stock app, Edit, View and Window menus). Main turns it into an Electron menu and
// rebuilds it when anything here changes. Accelerators come from the shortcut catalog, so a
// menu item and the Keyboard Shortcuts window can't disagree.

import type { CommandAvailability } from '../game/commandAvailability'
import type { Translate } from '../i18n/translator'
import type { AppShortcut } from '../shortcuts/catalog'
import type { WindowEntry } from '../windows/dockMenuEntries'

/** The Game menu's actions, one per item. */
export type GameMenuAction =
  | 'returnToBoard'
  | 'nextRound'
  | 'finalOpenpardy'
  | 'revealAnswer'
  | 'toggleTimer'
  | 'resetTimer'
  | 'timerMinus5'
  | 'timerPlus5'
  | 'showDisplay'
  | 'buzzers'
  | 'joinScreen'

/** What a menu item does when chosen. */
export type MenuCommand =
  | { readonly type: 'newBoard' }
  | { readonly type: 'importBoard' }
  | { readonly type: 'openRecent'; readonly path: string }
  | { readonly type: 'clearRecents' }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }
  | { readonly type: 'settings' }
  | { readonly type: 'game'; readonly action: GameMenuAction }
  | { readonly type: 'focusWindow'; readonly windowId: number }
  | { readonly type: 'showWalkthrough' }
  | { readonly type: 'keyboardShortcuts' }
  | { readonly type: 'showLogs' }

/** Items Electron (or the OS) implements itself. */
export type MenuRole =
  | 'about'
  | 'services'
  | 'hide'
  | 'hideOthers'
  | 'unhide'
  | 'quit'
  | 'close'
  | 'cut'
  | 'copy'
  | 'paste'
  | 'selectAll'
  | 'togglefullscreen'
  | 'minimize'
  | 'zoom'
  | 'front'

export type MenuItemSpec =
  | {
      readonly kind: 'command'
      /** Stable id, also the Electron `MenuItem.id` (e2e tests click items by it). */
      readonly id: string
      readonly title: string
      readonly command: MenuCommand
      readonly enabled: boolean
      readonly shortcut?: AppShortcut
      readonly checked?: boolean
    }
  | { readonly kind: 'role'; readonly role: MenuRole; readonly shortcut?: AppShortcut }
  | { readonly kind: 'separator' }
  | {
      readonly kind: 'submenu'
      readonly id: string
      readonly title: string
      readonly items: readonly MenuItemSpec[]
    }

export interface MenuSpec {
  readonly id: 'app' | 'file' | 'edit' | 'view' | 'game' | 'window' | 'help'
  readonly title: string
  /** Electron's special menus: the macOS app menu, Window and Help. */
  readonly role?: 'appMenu' | 'windowMenu' | 'help'
  readonly items: readonly MenuItemSpec[]
}

export interface MenuModelInput {
  readonly isMac: boolean
  readonly t: Translate
  readonly availability: CommandAvailability
  readonly timerRunning: boolean
  readonly joinScreenOnDisplay: boolean
  /** Show Walkthrough is offered only on the launch screen. */
  readonly walkthroughAvailable: boolean
  /** File ▸ Open Recent, newest first. */
  readonly recentFileNames: readonly { readonly path: string; readonly name: string }[]
  /** Edit ▸ Undo / Redo for the focused window: undefined when there's nothing to undo. */
  readonly undo: UndoMenuState
  /**
   * The Window menu's list on Windows and Linux (already filtered by `dockMenuEntries`). macOS
   * lists the windows in its own Window menu, as it does for Macpardy.
   */
  readonly windows: readonly WindowEntry[]
  /** Help ▸ Show Logs is listed but off until the Logs window exists (#9). */
  readonly logsAvailable: boolean
}

export interface UndoMenuState {
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly undoName?: string | undefined
  readonly redoName?: string | undefined
}

const separator: MenuItemSpec = { kind: 'separator' }

function command(
  id: string,
  title: string,
  cmd: MenuCommand,
  options: {
    readonly enabled?: boolean
    readonly shortcut?: AppShortcut
    readonly checked?: boolean
  } = {},
): MenuItemSpec {
  return {
    kind: 'command',
    id,
    title,
    command: cmd,
    enabled: options.enabled ?? true,
    ...(options.shortcut === undefined ? {} : { shortcut: options.shortcut }),
    ...(options.checked === undefined ? {} : { checked: options.checked }),
  }
}

function game(
  action: GameMenuAction,
  title: string,
  enabled: boolean,
  shortcut: AppShortcut,
): MenuItemSpec {
  return command(`game.${action}`, title, { type: 'game', action }, { enabled, shortcut })
}

/** The whole menu bar, left to right. */
export function buildMenuModel(input: MenuModelInput): MenuSpec[] {
  const { t, isMac, availability: can } = input
  const settings = command(
    'app.settings',
    t('menu.app.settings'),
    { type: 'settings' },
    { shortcut: 'settings' },
  )

  const menus: MenuSpec[] = []
  if (isMac) {
    menus.push({
      id: 'app',
      title: t('app.name'),
      role: 'appMenu',
      items: [
        { kind: 'role', role: 'about' },
        separator,
        settings,
        separator,
        { kind: 'role', role: 'services' },
        separator,
        { kind: 'role', role: 'hide' },
        { kind: 'role', role: 'hideOthers' },
        { kind: 'role', role: 'unhide' },
        separator,
        { kind: 'role', role: 'quit' },
      ],
    })
  }

  const recentItems: MenuItemSpec[] =
    input.recentFileNames.length === 0
      ? [
          command(
            'file.noRecentBoards',
            t('menu.file.no_recent_boards'),
            { type: 'clearRecents' },
            { enabled: false },
          ),
        ]
      : [
          ...input.recentFileNames.map((recent, index) =>
            command(`file.recent.${index}`, recent.name, { type: 'openRecent', path: recent.path }),
          ),
          separator,
          command('file.clearRecents', t('menu.file.clear_menu'), { type: 'clearRecents' }),
        ]

  menus.push({
    id: 'file',
    title: t('menu.file'),
    items: [
      command(
        'file.newBoard',
        t('menu.file.new_board'),
        { type: 'newBoard' },
        { shortcut: 'newBoard' },
      ),
      command(
        'file.importBoard',
        t('menu.file.import_board'),
        { type: 'importBoard' },
        { shortcut: 'importBoard' },
      ),
      {
        kind: 'submenu',
        id: 'file.openRecent',
        title: t('menu.file.open_recent'),
        items: recentItems,
      },
      separator,
      { kind: 'role', role: 'close', shortcut: 'closeWindow' },
      ...(isMac ? [] : [{ kind: 'role', role: 'quit' } as const]),
    ],
  })

  const { undo } = input
  menus.push({
    id: 'edit',
    title: t('menu.edit'),
    items: [
      command(
        'edit.undo',
        undo.undoName === undefined ? t('menu.edit.undo') : t('create.undo.named', [undo.undoName]),
        { type: 'undo' },
        { enabled: undo.canUndo, shortcut: 'undo' },
      ),
      command(
        'edit.redo',
        undo.redoName === undefined ? t('menu.edit.redo') : t('create.redo.named', [undo.redoName]),
        { type: 'redo' },
        { enabled: undo.canRedo, shortcut: 'redo' },
      ),
      separator,
      { kind: 'role', role: 'cut' },
      { kind: 'role', role: 'copy' },
      { kind: 'role', role: 'paste' },
      { kind: 'role', role: 'selectAll' },
      // Windows and Linux have no app menu: Settings lives here (PORTING.md §5).
      ...(isMac ? [] : [separator, settings]),
    ],
  })

  menus.push({
    id: 'view',
    title: t('menu.view'),
    items: [{ kind: 'role', role: 'togglefullscreen', shortcut: 'fullScreen' }],
  })

  menus.push({
    id: 'game',
    title: t('menu.game'),
    items: [
      game(
        'returnToBoard',
        t('control.question.button.return_to_board'),
        can.canReturnToBoard,
        'returnToBoard',
      ),
      game('nextRound', t('control.board.button.next_round'), can.canAdvanceRound, 'nextRound'),
      game('finalOpenpardy', t('round.final_openpardy'), can.canGoToFinal, 'finalOpenpardy'),
      separator,
      game(
        'revealAnswer',
        t('control.question.button.reveal_answer'),
        can.canRevealAnswer,
        'revealAnswer',
      ),
      game(
        'toggleTimer',
        t(input.timerRunning ? 'menu.game.timer.pause' : 'menu.game.timer.start'),
        can.canControlTimer,
        'toggleTimer',
      ),
      game('resetTimer', t('menu.game.timer.reset'), can.canControlTimer, 'resetTimer'),
      game('timerMinus5', t('menu.game.timer.minus_5'), can.canControlTimer, 'timerMinus5'),
      game('timerPlus5', t('menu.game.timer.plus_5'), can.canControlTimer, 'timerPlus5'),
      separator,
      game('showDisplay', t('control.toolbar.show_display'), can.canShowDisplay, 'showDisplay'),
      game('buzzers', t('menu.game.buzzers'), can.canOpenBuzzers, 'buzzers'),
      game(
        'joinScreen',
        t(input.joinScreenOnDisplay ? 'menu.game.join_screen.hide' : 'menu.game.join_screen.show'),
        can.canShowJoinScreen,
        'joinScreen',
      ),
    ],
  })

  const windowList = (isMac ? [] : input.windows).map((entry) =>
    command(
      `window.focus.${entry.index}`,
      entry.title,
      { type: 'focusWindow', windowId: entry.id },
      { checked: entry.isFocused },
    ),
  )
  menus.push({
    id: 'window',
    title: t('menu.window'),
    role: 'windowMenu',
    items: [
      { kind: 'role', role: 'minimize', shortcut: 'minimize' },
      ...(isMac ? [{ kind: 'role', role: 'zoom' } as const] : []),
      ...(windowList.length === 0 ? [] : [separator, ...windowList]),
      ...(isMac ? [separator, { kind: 'role', role: 'front' } as const] : []),
    ],
  })

  menus.push({
    id: 'help',
    title: t('menu.help'),
    role: 'help',
    items: [
      command(
        'help.showWalkthrough',
        t('menu.help.show_walkthrough'),
        { type: 'showWalkthrough' },
        { enabled: input.walkthroughAvailable },
      ),
      command(
        'help.keyboardShortcuts',
        t('menu.help.keyboard_shortcuts'),
        { type: 'keyboardShortcuts' },
        { shortcut: 'keyboardShortcuts' },
      ),
      command(
        'help.showLogs',
        t('menu.help.show_logs'),
        { type: 'showLogs' },
        { enabled: input.logsAvailable, shortcut: 'showLogs' },
      ),
    ],
  })

  return menus
}

/** Every item in the menus, submenus included, depth first. */
export function allMenuItems(menus: readonly MenuSpec[]): MenuItemSpec[] {
  const walk = (items: readonly MenuItemSpec[]): MenuItemSpec[] =>
    items.flatMap((item) => (item.kind === 'submenu' ? [item, ...walk(item.items)] : [item]))
  return menus.flatMap((menu) => walk(menu.items))
}

/** The command item with this id, if any. */
export function findMenuItem(
  menus: readonly MenuSpec[],
  id: string,
): Extract<MenuItemSpec, { kind: 'command' }> | undefined {
  for (const item of allMenuItems(menus)) {
    if (item.kind === 'command' && item.id === id) return item
  }
  return undefined
}
