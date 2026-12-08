import { app, session } from 'electron'
import { SettingsKey } from '../core/settings/appSettings'
import { bundledGameBoards, listBundledGames } from './boards/BundledGames'
import { electronOsRecents } from './boards/electronRecents'
import { fileRecentsStorage, RecentBoards } from './boards/RecentBoards'
import { bundledGamesDirectory } from './boards/resourcePaths'
import { GameHost } from './game/GameHost'
import { t } from './i18n'
import { registerIpc } from './ipc/registerIpc'
import { AppLogger, setLogSink, stdoutSink } from './logging/AppLogger'
import { SaveStore } from './persistence/SaveStore'
import { SettingsStore } from './persistence/SettingsStore'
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
  })

  registerIpc({ host, windows, recents, builtInGames, loadDeps })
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
