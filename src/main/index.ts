import { randomInt } from 'node:crypto'
import { access, constants, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  net,
  powerSaveBlocker,
  protocol,
  safeStorage,
  session,
} from 'electron'
import { CUSTOM_TRACK_EXTENSIONS } from '../core/sound/audioSniff'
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
import { LogCenter } from './logging/LogCenter'
import { LogFileStore } from './logging/LogFileStore'
import { LogsHost } from './logging/LogsHost'
import { isKeystoreBacked, SafeStorageHostTokenStore } from './persistence/HostTokenStore'
import { SaveStore } from './persistence/SaveStore'
import { SettingsStore } from './persistence/SettingsStore'
import { SettingsHost } from './settings/SettingsHost'
import { CustomTrackStore, NotAudioError } from './sound/CustomTrackStore'
import { MUSIC_SCHEME, musicFileFor } from './sound/musicUrl'
import { systemClock } from './util/systemClock'
import { systemScheduler } from './util/systemScheduler'
import { uuid } from './util/uuid'
import { denyAllPermissions, hardenWebContents } from './windows/security'
import { WindowManager } from './windows/WindowManager'
import { IpcChannel } from '../shared/ipc'

const windows = new WindowManager()

// Serves the host's own soundtrack to `<audio>` (see sound/musicUrl.ts); must precede `ready`.
protocol.registerSchemesAsPrivileged([
  { scheme: MUSIC_SCHEME, privileges: { standard: true, secure: true, stream: true } },
])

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

// Openpardy ▸ About Openpardy shows the package.json version, in development as well.
app.setAboutPanelOptions({
  applicationName: 'Openpardy',
  applicationVersion: app.getVersion(),
  copyright: 'Copyright © 2026 Jimmy Kane',
})

/** `macOS 15.3`, `Windows 10.0.22631 (Windows 11 Pro)`, `Linux 6.8.0 (#1 SMP …)`. */
function osDescription(): string {
  switch (process.platform) {
    case 'darwin':
      return `macOS ${process.getSystemVersion()}`
    case 'win32':
      return `Windows ${os.release()} (${os.version()})`
    default:
      return `Linux ${os.release()} (${os.version()})`
  }
}

const machineDescription = (): string => `${os.arch()}, ${os.cpus()[0]?.model.trim() ?? 'unknown'}`

/** Minutes local time is ahead of UTC at that moment, for the text logs and export name. */
const localUtcOffset = (at: number): number => -new Date(at).getTimezoneOffset()

async function launch(): Promise<void> {
  const userData = app.getPath('userData')
  // Logging first, so every later line reaches the Logs window and this launch's log file.
  const logStore = new LogFileStore({
    directory: path.join(userData, 'Logs'),
    launchedAt: systemClock.now(),
    scheduler: systemScheduler,
    newId: uuid,
  })
  const logCenter = new LogCenter({
    newId: uuid,
    scheduler: systemScheduler,
    persist: (entries) => {
      logStore.append(entries)
    },
  })
  setLogSink((entry) => {
    logCenter.submit(entry)
    stdoutSink(entry)
  })
  void logStore.start()
  const appDescription = `Openpardy ${app.getVersion()}`
  AppLogger.control.info(`${appDescription} launched on ${osDescription()}`)
  AppLogger.control.app(`launch ${appDescription} ${osDescription()} ${machineDescription()}`)
  denyAllPermissions(session.defaultSession)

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
  const customTrack = await CustomTrackStore.open({ baseDirectory: userData })
  protocol.handle(MUSIC_SCHEME, (request) => {
    const file = musicFileFor(request.url, customTrack.filePath)
    if (file === undefined) return new Response(null, { status: 404 })
    return net.fetch(pathToFileURL(file).toString(), { headers: request.headers })
  })
  const settingsHost = new SettingsHost({
    settings,
    tokenStore,
    customTrack,
    pickAudioFile: async () => {
      const options = {
        properties: ['openFile' as const],
        filters: [
          { name: t('settings.sound.file_filter'), extensions: [...CUSTOM_TRACK_EXTENSIONS] },
        ],
      }
      const parent = BrowserWindow.getFocusedWindow()
      const result = parent
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options)
      return result.canceled ? undefined : result.filePaths[0]
    },
    addTrackFailed: (error) => {
      const options = {
        type: 'warning' as const,
        message: t('settings.sound.add_track.error'),
        detail:
          error instanceof NotAudioError
            ? t('settings.sound.add_track.not_audio')
            : error instanceof Error
              ? error.message
              : String(error),
      }
      const parent = BrowserWindow.getFocusedWindow()
      void (parent ? dialog.showMessageBox(parent, options) : dialog.showMessageBox(options))
    },
    log: AppLogger.control,
  })
  // Macpardy stops a preview when Settings closes (the popover stops its own on close).
  windows.onClosed('settings', () => {
    settingsHost.stopPreview()
  })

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
  const logsHost = new LogsHost({
    store: logStore,
    clock: systemClock,
    offset: localUtcOffset,
    systemInfo: () => {
      const view = host.view()
      return {
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        appVersion: app.getVersion(),
        os: osDescription(),
        machine: machineDescription(),
        buzzerPort: buzzerSettings.port(),
        serverRunning: buzzer.isRunning,
        joinedPhones: buzzer.connectedCount,
        teamCount: view.game.game.teams.length,
        addresses: currentAddresses(),
      }
    },
    chooseSavePath: async (defaultName) => {
      const options = {
        defaultPath: defaultName,
        // Shown on macOS only; the Logs window says the same next to the button elsewhere.
        message: t('logs.export.privacy_note'),
        filters: [{ name: 'Zip', extensions: ['zip'] }],
      }
      const owner = windows.isOpen('logs') ? windows.show('logs') : undefined
      const result = owner
        ? await dialog.showSaveDialog(owner, options)
        : await dialog.showSaveDialog(options)
      return result.canceled ? undefined : result.filePath
    },
    writeFile: (filePath, data) => writeFile(filePath, data),
    log: AppLogger.database,
  })
  registerIpc({
    host,
    settingsHost,
    windows,
    recents,
    builtInGames,
    loadDeps,
    coordinator,
    logCenter,
    logsHost,
  })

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
    AppLogger.control.info('Openpardy quitting')
    void host
      .shutdown()
      .finally(() =>
        // Write the last lines, but never hold up quitting for more than half a second.
        Promise.race([
          logStore.flush(),
          new Promise<void>((resolve) => systemScheduler.schedule(500, resolve)),
        ]),
      )
      .finally(() => {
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
