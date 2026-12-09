import { randomInt } from 'node:crypto'
import { app, clipboard, powerSaveBlocker, safeStorage, session } from 'electron'
import { SettingsKey } from '../core/settings/appSettings'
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

  registerIpc({ host, settingsHost, windows, recents, builtInGames, loadDeps })
  const editor = registerEditorIpc({
    host,
    windows,
    recents,
    session: new EditorSession(AppLogger.control),
    loadDeps,
    gamesDirectory,
    builtInGames,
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
    void host.shutdown().finally(() => {
      app.quit()
    })
  })

  await host.start()
  windows.show('control')
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('web-contents-created', (_event, contents) => {
    hardenWebContents(contents)
  })
  app.on('second-instance', () => {
    windows.show('control')
  })
  // Closing the Control window quits, on macOS too (as in Macpardy).
  app.on('window-all-closed', () => {
    app.quit()
  })
  void app.whenReady().then(launch)
}
