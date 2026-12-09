import { randomInt } from 'node:crypto'
import { access, constants, readFile } from 'node:fs/promises'
import { app, clipboard, dialog, powerSaveBlocker, safeStorage, session } from 'electron'
import { boardPathFromArgv, OPENABLE_BOARD_EXTENSIONS } from '../core/board/openableBoard'
import { SettingsKey } from '../core/settings/appSettings'
import { BoardOpenCoordinator } from './boards/BoardOpenCoordinator'
import { bundledGameBoards, listBundledGames } from './boards/BundledGames'
import { electronOsRecents } from './boards/electronRecents'
import { fileRecentsStorage, RecentBoards } from './boards/RecentBoards'
import { bundledGamesDirectory, buzzerPagePath } from './boards/resourcePaths'
import { BuzzerState } from './buzzer/BuzzerState'
import type { BuzzerBackend } from './buzzer/BuzzerBackend'
import { EmbeddedBackend } from './buzzer/EmbeddedBackend'
import { WsHostSocket } from './buzzer/HostSocket'
import { currentAddresses } from './buzzer/LocalNetworkInterfaces'
import { qrDataUrl } from './buzzer/qr'
import { RemoteBackend } from './buzzer/RemoteBackend'
import { GameHost } from './game/GameHost'
import { t } from './i18n'
import { EditorSession } from './boards/EditorSession'
import { registerEditorIpc } from './ipc/registerEditorIpc'
import { registerIpc } from './ipc/registerIpc'
import { installAppMenu, type AppMenu } from './menu/applicationMenu'
import { AppLogger, setLogSink, stdoutSink } from './logging/AppLogger'
import { isKeystoreBacked, SafeStorageHostTokenStore } from './persistence/HostTokenStore'
import { SaveStore } from './persistence/SaveStore'
import { SettingsStore } from './persistence/SettingsStore'
import { SettingsHost } from './settings/SettingsHost'
import { systemClock } from './util/systemClock'
import { systemScheduler } from './util/systemScheduler'
import { uuid } from './util/uuid'
import { denyAllPermissions, hardenWebContents } from './windows/security'
import { WindowManager } from './windows/WindowManager'
import { IpcChannel } from '../shared/ipc'

const windows = new WindowManager()

/**
 * Board files the OS hands the app (double-click, a drop on the Dock icon, a path on the command
 * line). They wait here until the app has launched, then go to the board-open coordinator.
 */
let openBoard: ((filePath: string) => void) | undefined
const queuedBoards: string[] = []
function openFromOs(filePath: string): void {
  AppLogger.control.info(`app: asked by the OS to open a board`)
  if (openBoard) openBoard(filePath)
  else queuedBoards.push(filePath)
}

// E2E tests run each launch against a fresh folder instead of the user's settings and save.
const userDataOverride = process.env['OPENPARDY_USER_DATA']
if (userDataOverride !== undefined && userDataOverride !== '') {
  app.setPath('userData', userDataOverride)
}

async function launch(): Promise<void> {
  setLogSink(stdoutSink)
  AppLogger.control.info(`app: Openpardy ${app.getVersion()} launched`)
  denyAllPermissions(session.defaultSession)

  const userData = app.getPath('userData')
  const settings = await SettingsStore.open({ baseDirectory: userData })
  const recents = await RecentBoards.create(fileRecentsStorage(userData), { os: electronOsRecents })
  const loadDeps = { t, newId: uuid }
  const gamesDirectory = bundledGamesDirectory()
  const builtInGames = () => listBundledGames(gamesDirectory, loadDeps)
  const buzzerSettings = settings.buzzerSettings()
  const pagePath = buzzerPagePath()
  const tokenStore = await SafeStorageHostTokenStore.open({
    baseDirectory: userData,
    cipher: {
      // Linux without a keyring falls back to a fixed key: not real encryption, so refuse it.
      isAvailable: async () =>
        (await safeStorage.isAsyncEncryptionAvailable()) &&
        isKeystoreBacked(process.platform, await safeStorage.encryptStringAsync('probe')),
      encrypt: (text) => safeStorage.encryptStringAsync(text),
      decrypt: async (data) => {
        const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(data)
        return { text: result, shouldReEncrypt }
      },
    },
  })
  const settingsHost = new SettingsHost({ settings, tokenStore, log: AppLogger.control })

  // Built-in or self-hosted, read from Settings every time the buzzers start.
  const createBackend = (): BuzzerBackend =>
    buzzerSettings.serverMode() === 'external'
      ? new RemoteBackend({
          address: () => buzzerSettings.externalServerAddress(),
          tokenStore,
          socketFactory: (url) => new WsHostSocket(url),
          clock: systemClock,
          scheduler: systemScheduler,
          clientName: `Openpardy/${app.getVersion()}`,
        })
      : new EmbeddedBackend({
          port: () => buzzerSettings.port(),
          pagePath,
          addresses: currentAddresses,
          clock: systemClock,
          scheduler: systemScheduler,
          randomInt: (maxExclusive) => randomInt(maxExclusive),
          // Phones lose their buzzer if the computer sleeps mid-game.
          keepAwake: () => {
            const id = powerSaveBlocker.start('prevent-app-suspension')
            return () => {
              powerSaveBlocker.stop(id)
            }
          },
        })

  const buzzer = new BuzzerState({
    createBackend,
    enabled: () => buzzerSettings.enabled(),
    qrCode: qrDataUrl,
  })

  const host = new GameHost({
    clock: systemClock,
    scheduler: systemScheduler,
    newId: uuid,
    t,
    settings: settings.gameSettings(),
    log: AppLogger.control,
    saveStore: new SaveStore({ baseDirectory: userData }),
    sound: (command) => {
      windows.control?.webContents.send(IpcChannel.sound, command)
    },
    loadBuiltIn: async (gameId) => {
      const game = (await builtInGames()).find((candidate) => candidate.id === gameId)
      if (game === undefined) throw new Error(`No built-in game ${gameId}`)
      return bundledGameBoards(game, gamesDirectory, loadDeps)
    },
    showDisplay: () => {
      windows.show('display')
    },
    walkthroughSeen: {
      seen: () => settings.get(SettingsKey.walkthroughSeen) === true,
      markSeen: () => {
        void settings.set(SettingsKey.walkthroughSeen, true)
      },
    },
    buzzer,
    buzzersEnabled: () => buzzerSettings.enabled(),
    setBuzzersEnabled: (enabled) => settings.set(SettingsKey.buzzersEnabled, enabled),
    copyText: (text) => {
      clipboard.writeText(text).catch((error: unknown) => {
        AppLogger.buzzer.warning(`Couldn't copy the join link: ${String(error)}`)
      })
    },
  })
  settings.onChange((key) => {
    if (key === SettingsKey.buzzersEnabled) void host.buzzersEnabledChanged()
  })

  // The menu is installed once the windows are up; the editor reports its undo steps to it.
  const menu: { current?: AppMenu } = {}
  const editor = registerEditorIpc({
    host,
    windows,
    recents,
    session: new EditorSession(AppLogger.control),
    loadDeps,
    gamesDirectory,
    builtInGames,
    onUndoState: (state) => menu.current?.setEditorUndo(state),
  })
  const coordinator = new BoardOpenCoordinator({
    recents,
    loadDeps,
    log: AppLogger.database,
    readFile: (filePath) => readFile(filePath),
    isReadable: (filePath) =>
      access(filePath, constants.R_OK).then(
        () => true,
        () => false,
      ),
    pickFile: async () => {
      const options = {
        properties: ['openFile' as const],
        filters: [
          { name: t('launch.file_filter.boards'), extensions: [...OPENABLE_BOARD_EXTENSIONS] },
        ],
      }
      const control = windows.control
      const result = control
        ? await dialog.showOpenDialog(control, options)
        : await dialog.showOpenDialog(options)
      return result.canceled ? undefined : result.filePaths[0]
    },
    isGameRunning: () => host.hasSelectedGame,
    startGame: (boards) => {
      host.startGame(boards)
    },
    editorHasUnsavedEdits: editor.hasUnsavedEdits,
    openInEditor: editor.editDraft,
    prompt: (prompt) => {
      windows.show('control').webContents.send(IpcChannel.boardOpenPrompt, prompt)
    },
  })
  registerIpc({ host, settingsHost, windows, recents, builtInGames, loadDeps, coordinator })

  // Unsaved edits in the editor ask first. Then tell phones the game ended before quitting, so
  // they don't wait for a host that's gone.
  let shutDown = false
  app.on('before-quit', (event) => {
    if (shutDown) return
    if (editor.interceptQuit()) {
      event.preventDefault()
      return
    }
    event.preventDefault()
    shutDown = true
    void host.shutdown().finally(() => {
      app.quit()
    })
  })

  await host.start()
  windows.show('control')
  menu.current = installAppMenu({
    host,
    windows,
    recents,
    coordinator,
    newBoard: editor.openNew,
    isMac: process.platform === 'darwin',
  })

  openBoard = (filePath) => {
    windows.show('control')
    coordinator.open(filePath)
  }
  // Windows and Linux pass a double-clicked board on the command line.
  const fromArgv = boardPathFromArgv(process.argv)
  if (fromArgv !== undefined) queuedBoards.push(fromArgv)
  for (const filePath of queuedBoards.splice(0)) openBoard(filePath)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('web-contents-created', (_event, contents) => {
    hardenWebContents(contents)
  })
  // A second launch (another board double-clicked on Windows or Linux) goes to this one.
  app.on('second-instance', (_event, argv) => {
    windows.show('control')
    const filePath = boardPathFromArgv(argv)
    if (filePath !== undefined) openFromOs(filePath)
  })
  // macOS: a board double-clicked in Finder or dropped on the Dock icon, even before launch.
  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    openFromOs(filePath)
  })
  // Closing the Control window quits, on macOS too (as in Macpardy).
  app.on('window-all-closed', () => {
    app.quit()
  })
  void app.whenReady().then(launch)
}
