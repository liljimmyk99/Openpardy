// Connects the windows to the game host (PORTING.md §3.1). Every payload from a window is
// checked with the schemas in ./schemas before anything acts on it.

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { dialog, ipcMain, type WebContents } from 'electron'
import { describe as describeIntent } from '../../core/logging/verbose'
import { IpcChannel, type PlayFileResult, type BuiltInGameItem } from '../../shared/ipc'
import type { GameHost } from '../game/GameHost'
import type { SettingsHost } from '../settings/SettingsHost'
import { t } from '../i18n'
import { AppLogger } from '../logging/AppLogger'
import { fileKind, loadGame, splitFileName, type LoadDeps } from '../boards/BoardLoader'
import type { BoardOpenCoordinator } from '../boards/BoardOpenCoordinator'
import type { RecentBoards } from '../boards/RecentBoards'
import type { LogCenter } from '../logging/LogCenter'
import type { LogsHost } from '../logging/LogsHost'
import type { WindowManager } from '../windows/WindowManager'
import { errorText, loadProblemItems } from './loadProblems'
import {
  parseBoardOpenAnswer,
  parseIntent,
  parseLogEntry,
  parseLogRunName,
  parseQuestionId,
  parseSettingsIntent,
} from './schemas'

export interface IpcDeps {
  readonly host: GameHost
  readonly settingsHost: SettingsHost
  readonly windows: WindowManager
  readonly recents: RecentBoards
  readonly builtInGames: () => Promise<readonly BuiltInGameItem[]>
  readonly loadDeps: LoadDeps
  readonly coordinator: BoardOpenCoordinator
  readonly logCenter: LogCenter
  readonly logsHost: LogsHost
}

/** Board files the launch screen's Play picker opens (Macpardy: `.macpardy` and `.json`). */
const PLAY_EXTENSIONS = ['openpardy', 'macpardy', 'json']

export function registerIpc({
  host,
  settingsHost,
  windows,
  recents,
  builtInGames,
  loadDeps,
  coordinator,
  logCenter,
  logsHost,
}: IpcDeps): void {
  const subscriptions = new Map<number, () => void>()

  const subscribe = (contents: WebContents) => {
    subscriptions.get(contents.id)?.()
    const unsubscribe = host.subscribe((view) => {
      if (!contents.isDestroyed()) contents.send(IpcChannel.view, view)
    })
    subscriptions.set(contents.id, unsubscribe)
    contents.once('destroyed', () => {
      subscriptions.get(contents.id)?.()
      subscriptions.delete(contents.id)
    })
  }

  ipcMain.on(IpcChannel.subscribe, (event) => {
    subscribe(event.sender)
  })

  ipcMain.on(IpcChannel.intent, (_event, payload: unknown) => {
    const intent = parseIntent(payload)
    if (intent === undefined) {
      AppLogger.control.warning('Ignored an invalid intent from a window')
      return
    }
    host.dispatch(intent).catch((error: unknown) => {
      AppLogger.control.error(`Intent ${describeIntent(intent.type)} failed: ${errorText(error)}`)
    })
  })

  const settingsSubscriptions = new Map<number, () => void>()
  ipcMain.on(IpcChannel.settingsSubscribe, (event) => {
    const contents = event.sender
    settingsSubscriptions.get(contents.id)?.()
    const unsubscribe = settingsHost.subscribe((view) => {
      if (!contents.isDestroyed()) contents.send(IpcChannel.settingsView, view)
    })
    settingsSubscriptions.set(contents.id, unsubscribe)
    contents.once('destroyed', () => {
      settingsSubscriptions.get(contents.id)?.()
      settingsSubscriptions.delete(contents.id)
    })
  })

  ipcMain.on(IpcChannel.settingsIntent, (_event, payload: unknown) => {
    const intent = parseSettingsIntent(payload)
    if (intent === undefined) {
      AppLogger.control.warning('Ignored an invalid settings change from a window')
      return
    }
    // Logged by type only: `setHostToken` carries the token.
    settingsHost.dispatch(intent).catch((error: unknown) => {
      AppLogger.control.error(`Settings change ${intent.type} failed: ${errorText(error)}`)
    })
  })

  ipcMain.on(IpcChannel.openSettings, () => {
    windows.show('settings')
  })

  ipcMain.on(IpcChannel.openShortcuts, () => {
    windows.show('shortcuts')
  })

  ipcMain.on(IpcChannel.openLogs, () => {
    windows.show('logs')
  })

  // Only the Logs window subscribes; it gets every kept line, then new lines in batches.
  const logsSubscriptions = new Map<number, () => void>()
  ipcMain.on(IpcChannel.logsSubscribe, (event) => {
    const contents = event.sender
    logsSubscriptions.get(contents.id)?.()
    const unsubscribe = logCenter.subscribe((update) => {
      if (!contents.isDestroyed()) contents.send(IpcChannel.logsView, update)
    })
    logsSubscriptions.set(contents.id, unsubscribe)
    contents.once('destroyed', () => {
      logsSubscriptions.get(contents.id)?.()
      logsSubscriptions.delete(contents.id)
    })
  })

  ipcMain.handle(IpcChannel.logsListRuns, () => logsHost.listRuns())

  ipcMain.handle(IpcChannel.logsReadRun, (_event, payload: unknown) => {
    const fileName = parseLogRunName(payload)
    return fileName === undefined ? [] : logsHost.readRun(fileName)
  })

  ipcMain.handle(IpcChannel.logsExport, () => logsHost.exportLogs())

  // A Control window that has just loaded shows the question that's still open.
  ipcMain.on(IpcChannel.boardOpenSubscribe, (event) => {
    const prompt = coordinator.currentPrompt
    if (prompt !== undefined) event.sender.send(IpcChannel.boardOpenPrompt, prompt)
  })

  ipcMain.on(IpcChannel.boardOpenAnswer, (_event, payload: unknown) => {
    const answer = parseBoardOpenAnswer(payload)
    if (answer === undefined) {
      AppLogger.control.warning('Ignored an invalid board-open answer from a window')
      return
    }
    coordinator.answer(answer).catch((error: unknown) => {
      AppLogger.database.error(`Opening a board failed: ${errorText(error)}`)
    })
  })

  ipcMain.on(IpcChannel.log, (_event, payload: unknown) => {
    const entry = parseLogEntry(payload)
    if (entry === undefined) return
    const meta = {
      ...(entry.team === undefined ? {} : { team: entry.team }),
      ...(entry.remote === undefined ? {} : { remote: entry.remote }),
    }
    AppLogger[entry.category][entry.level](entry.message, meta)
  })

  ipcMain.handle(IpcChannel.questionImage, (_event, payload: unknown) => {
    const questionId = parseQuestionId(payload)
    return questionId === undefined ? undefined : host.questionImage(questionId)
  })

  ipcMain.handle(IpcChannel.builtInGames, () => builtInGames())

  ipcMain.handle(IpcChannel.playFile, async (): Promise<PlayFileResult> => {
    if (host.hasSelectedGame) return { kind: 'cancelled' }
    const options = {
      properties: ['openFile' as const],
      filters: [{ name: t('launch.file_filter.boards'), extensions: PLAY_EXTENSIONS }],
    }
    const control = windows.control
    const result = control
      ? await dialog.showOpenDialog(control, options)
      : await dialog.showOpenDialog(options)
    const filePath = result.filePaths[0]
    if (result.canceled || filePath === undefined) {
      AppLogger.control.debug('nav: Play file picker cancelled')
      return { kind: 'cancelled' }
    }
    const fileName = path.basename(filePath)
    try {
      const { extension, title } = splitFileName(fileName)
      const kind = fileKind(extension)
      if (kind === undefined || kind === 'csv') {
        return {
          kind: 'failed',
          fileName,
          problems: [{ message: t('board_load.error.unsupported_type', [extension]) }],
        }
      }
      const { boards } = loadGame(await readFile(filePath), kind, title, loadDeps)
      await recents.note(filePath)
      AppLogger.database.info(`Board file opened: ${fileName}`)
      host.startGame(boards)
      return { kind: 'started' }
    } catch (error) {
      AppLogger.database.error(`Board file failed to open: ${fileName}: ${errorText(error)}`)
      return { kind: 'failed', fileName, problems: loadProblemItems(fileName, error) }
    }
  })
}
