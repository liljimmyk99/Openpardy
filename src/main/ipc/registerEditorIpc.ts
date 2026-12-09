// The board editor and the New Game dialog's main-process side (PORTING.md §3.1, §5): opening
// boards for editing, picture import, save dialogs, Play Now, the CSV template and upload, and
// the "save changes?" handshake when the editor window closes or the app quits.

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { app, dialog, ipcMain, type BrowserWindow, type OpenDialogOptions } from 'electron'
import { makeBoards, trimmedTitle, type BoardDraft } from '../../core/board/boardDraft'
import {
  CsvImportError,
  defaultTextWarnings,
  importCsvBoards,
  type CsvIssue,
} from '../../core/csv/csvBoardImporter'
import { csvTemplateBytes, CSV_TEMPLATE_FILE_NAME } from '../../core/csv/csvBoardTemplate'
import { csvIssueLocation, csvIssueMessage } from '../../core/csv/csvIssueMessages'
import { makeDraft } from '../../core/model/boardDefaults'
import type { OpenpardyBoard } from '../../core/model/board'
import {
  IpcChannel,
  type BuiltInGameItem,
  type CsvIssueItem,
  type CsvSaveAndPlayResult,
  type CsvTemplateResult,
  type CsvUploadResult,
  type EditorImageResult,
  type EditorOpenRequest,
  type EditorOpenResult,
  type EditorSaveResult,
  type UndoMenuStateView,
} from '../../shared/ipc'
import { loadBoardDraft, splitFileName, type LoadDeps } from '../boards/BoardLoader'
import {
  PACKAGE_EXTENSION,
  PACKAGE_EXTENSIONS,
  writeJsonBoard,
  writePackage,
} from '../boards/BoardPackage'
import { bundledCopyFilename, bundledGameDraft } from '../boards/BundledGames'
import type { EditorSession } from '../boards/EditorSession'
import { defaultJsonFilename, pathForFormat, suggestedSaveName } from '../boards/FileService'
import { IMAGE_IMPORT_ERROR_KEY, ImageImportError, importImageFile } from '../boards/ImageImporter'
import type { RecentBoards } from '../boards/RecentBoards'
import type { GameHost } from '../game/GameHost'
import { t } from '../i18n'
import { AppLogger } from '../logging/AppLogger'
import type { WindowManager } from '../windows/WindowManager'
import { errorText, loadProblemItems } from './loadProblems'
import {
  parseBoolean,
  parseCloseResolution,
  parseEditorOpenRequest,
  parseEditorSaveRequest,
  parseUndoMenuState,
} from './schemas'

export interface EditorIpcDeps {
  readonly host: GameHost
  readonly windows: WindowManager
  readonly recents: RecentBoards
  readonly session: EditorSession
  readonly loadDeps: LoadDeps
  /** Where the built-in games are, if the app has any. */
  readonly gamesDirectory: string | undefined
  readonly builtInGames: () => Promise<readonly BuiltInGameItem[]>
  /** The editor's Undo / Redo steps changed (for the Edit menu). */
  readonly onUndoState: (state: UndoMenuStateView) => void
}

/** What the rest of main uses the editor for. */
export interface EditorControls {
  /** Called first by the app's `before-quit`: true means a prompt is showing and the quit waits. */
  readonly interceptQuit: () => boolean
  /** File ▸ New Board: a new board in the editor, or the open editor brought forward. */
  readonly openNew: () => void
  /** Opens `draft` (a board file) in the editor; the caller has already asked about edits. */
  readonly editDraft: (draft: BoardDraft) => void
  readonly hasUnsavedEdits: () => boolean
}

/** Boards the Edit Board picker opens: packages, JSON and CSV. */
const EDIT_EXTENSIONS = [...PACKAGE_EXTENSIONS, 'json', 'csv']

/** Pictures the editor accepts; the importer checks the bytes, not the name. */
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'heic', 'heif', 'gif', 'tif', 'tiff', 'bmp', 'webp']

function showOpen(parent: BrowserWindow | undefined, options: OpenDialogOptions) {
  return parent ? dialog.showOpenDialog(parent, options) : dialog.showOpenDialog(options)
}

function showSave(parent: BrowserWindow | undefined, options: Electron.SaveDialogOptions) {
  return parent ? dialog.showSaveDialog(parent, options) : dialog.showSaveDialog(options)
}

const issueItem = (issue: CsvIssue): CsvIssueItem => {
  const location = csvIssueLocation(issue, t)
  const message = csvIssueMessage(issue, t)
  return location === undefined ? { message } : { location, message }
}

/** Registers the editor and CSV channels and installs the close and quit guards. */
export function registerEditorIpc(deps: EditorIpcDeps): EditorControls {
  const { host, windows, recents, session, loadDeps } = deps
  const log = AppLogger.control

  const showEditor = (): void => {
    const existing = windows.editor
    windows.show('editor')
    // An open editor picks up a newly queued board; a new one takes it when it loads.
    if (existing) existing.webContents.send(IpcChannel.editorLoadQueued)
  }

  const askEditorToClose = (reason: 'closeWindow' | 'quitApp'): void => {
    const editor = windows.editor
    if (!editor) return
    windows.show('editor')
    editor.webContents.send(IpcChannel.editorCloseRequest, reason)
  }

  // Closing the editor with unsaved edits asks first (Macpardy `WindowCloseGuard`).
  windows.setCloseGuard('editor', (event) => {
    if (!session.hasUnsavedEdits) return
    event.preventDefault()
    if (session.requestClose('closeWindow')) askEditorToClose('closeWindow')
  })
  windows.onClosed('editor', () => {
    session.editorClosed()
  })
  // Closing Control quits the app; with unsaved edits, the quit asks first.
  windows.setCloseGuard('control', (event) => {
    if (!session.hasUnsavedEdits || !windows.isOpen('editor')) return
    event.preventDefault()
    app.quit()
  })

  const interceptQuit = (): boolean => {
    if (!session.hasUnsavedEdits || !windows.isOpen('editor')) return false
    const asked = session.requestClose('quitApp', (proceed) => {
      if (!proceed) return
      windows.editor?.destroy()
      app.quit()
    })
    if (asked) askEditorToClose('quitApp')
    else windows.show('editor')
    return true
  }

  ipcMain.on(IpcChannel.editorCloseResolved, (_event, payload: unknown) => {
    const resolution = parseCloseResolution(payload)
    if (resolution === undefined) return
    const request = session.finishClose(resolution.proceed)
    if (resolution.proceed && request === 'closeWindow') windows.editor?.destroy()
  })

  ipcMain.on(IpcChannel.editorUndoState, (_event, payload: unknown) => {
    const state = parseUndoMenuState(payload)
    if (state !== undefined) deps.onUndoState(state)
  })

  ipcMain.on(IpcChannel.editorSetDirty, (_event, payload: unknown) => {
    const dirty = parseBoolean(payload)
    if (dirty !== undefined) session.setUnsavedEdits(dirty)
  })

  ipcMain.handle(IpcChannel.editorTakePending, () => session.takePending())

  ipcMain.on(IpcChannel.editorClose, () => {
    session.setUnsavedEdits(false)
    windows.editor?.destroy()
  })

  ipcMain.handle(
    IpcChannel.editorOpen,
    async (_event, payload: unknown): Promise<EditorOpenResult> => {
      const request = parseEditorOpenRequest(payload)
      if (request === undefined) return { kind: 'cancelled' }
      return openInEditor(request)
    },
  )

  async function openInEditor(request: EditorOpenRequest): Promise<EditorOpenResult> {
    if (request.kind === 'new') {
      // Like Macpardy's New Board: an open editor is brought forward as it is.
      if (!windows.isOpen('editor')) {
        session.edit({ draft: makeDraft(loadDeps), isExisting: false })
      }
      windows.show('editor')
      return { kind: 'opened' }
    }
    if (session.hasUnsavedEdits && windows.isOpen('editor') && !request.force) {
      return { kind: 'needsConfirmReplace' }
    }
    if (request.kind === 'builtIn') {
      const game = (await deps.builtInGames()).find((candidate) => candidate.id === request.gameId)
      if (game === undefined || deps.gamesDirectory === undefined) return { kind: 'cancelled' }
      try {
        const draft = await bundledGameDraft(game, deps.gamesDirectory, loadDeps)
        session.edit({
          draft,
          isExisting: true,
          suggestedFilename: bundledCopyFilename(trimmedTitle(draft)),
        })
        showEditor()
        return { kind: 'opened' }
      } catch (error) {
        AppLogger.database.error(`Can't edit built-in ${game.id}: ${errorText(error)}`)
        return { kind: 'failed', fileName: game.id, problems: loadProblemItems(game.id, error) }
      }
    }

    const result = await showOpen(windows.control, {
      properties: ['openFile'],
      filters: [{ name: t('launch.file_filter.boards'), extensions: EDIT_EXTENSIONS }],
    })
    const filePath = result.filePaths[0]
    if (result.canceled || filePath === undefined) {
      log.debug('nav: Edit file picker cancelled')
      return { kind: 'cancelled' }
    }
    const fileName = path.basename(filePath)
    try {
      const draft = loadBoardDraft(await readFile(filePath), fileName, loadDeps)
      AppLogger.database.info(`Opened ${fileName} for editing`)
      await recents.note(filePath)
      session.edit({ draft, isExisting: true })
      showEditor()
      return { kind: 'opened' }
    } catch (error) {
      AppLogger.database.error(`Can't edit ${fileName}: ${errorText(error)}`)
      return { kind: 'failed', fileName, problems: loadProblemItems(fileName, error) }
    }
  }

  ipcMain.handle(IpcChannel.editorPickImage, async (): Promise<EditorImageResult> => {
    const result = await showOpen(windows.editor, {
      properties: ['openFile'],
      filters: [{ name: t('create.file_filter.images'), extensions: IMAGE_EXTENSIONS }],
    })
    const filePath = result.filePaths[0]
    if (result.canceled || filePath === undefined) return { kind: 'cancelled' }
    try {
      const image = await importImageFile(filePath)
      AppLogger.database.info(
        `Imported picture ${path.basename(filePath)} (${image.data.byteLength} bytes, ${image.fileExtension})`,
      )
      return { kind: 'imported', data: image.data, fileExtension: image.fileExtension }
    } catch (error) {
      AppLogger.database.error(`Picture import failed: ${errorText(error)}`)
      const key =
        error instanceof ImageImportError
          ? IMAGE_IMPORT_ERROR_KEY[error.kind]
          : IMAGE_IMPORT_ERROR_KEY.unreadable
      return { kind: 'failed', message: t(key) }
    }
  })

  ipcMain.handle(
    IpcChannel.editorSave,
    async (_event, payload: unknown): Promise<EditorSaveResult> => {
      const request = parseEditorSaveRequest(payload)
      if (request === undefined) {
        log.warning('Ignored an invalid save request from the editor')
        return { kind: 'failed', message: t('board_load.error.unreadable', ['invalid board']) }
      }
      const title = trimmedTitle(request.draft)
      const result = await showSave(windows.editor, {
        defaultPath: suggestedSaveName(title, request.format, request.suggestedFilename),
        filters:
          request.format === 'json'
            ? [{ name: t('create.file_filter.json'), extensions: ['json'] }]
            : [{ name: t('launch.file_filter.boards'), extensions: [PACKAGE_EXTENSION] }],
      })
      if (result.canceled || result.filePath === '') {
        log.debug('nav: Save Game panel cancelled')
        return { kind: 'cancelled' }
      }
      const filePath = pathForFormat(result.filePath, request.format)
      const fileName = path.basename(filePath)
      try {
        const boards = makeBoards(request.draft, loadDeps)
        const bytes =
          request.format === 'json' ? writeJsonBoard(boards, title) : writePackage(boards, title)
        await writeFile(filePath, bytes)
        await recents.note(filePath)
        session.noteSaved(boards)
        AppLogger.database.info(`Saved game ${fileName} (${request.format})`)
        return { kind: 'saved', fileName }
      } catch (error) {
        AppLogger.database.error(`Saving ${fileName} failed: ${errorText(error)}`)
        return { kind: 'failed', message: errorText(error) }
      }
    },
  )

  ipcMain.on(IpcChannel.editorPlayNow, () => {
    const boards = session.takeSavedBoards()
    session.setUnsavedEdits(false)
    windows.editor?.destroy()
    if (boards === undefined) return
    log.state(`EditorSession: play edited board (${boards.length} rounds)`)
    if (host.hasSelectedGame) {
      log.info('Ignoring edited board: a game is in progress')
    } else {
      host.startGame(boards)
    }
    windows.show('control')
  })

  // MARK: New Game from CSV

  let pendingCsv: { readonly title: string; readonly boards: OpenpardyBoard[] } | undefined

  ipcMain.handle(IpcChannel.csvSaveTemplate, async (): Promise<CsvTemplateResult> => {
    const result = await showSave(windows.control, {
      defaultPath: CSV_TEMPLATE_FILE_NAME,
      filters: [{ name: t('new_game.csv.file_filter'), extensions: ['csv'] }],
    })
    if (result.canceled || result.filePath === '') {
      return { kind: 'cancelled' }
    }
    const fileName = path.basename(result.filePath)
    try {
      await writeFile(result.filePath, csvTemplateBytes(loadDeps))
      AppLogger.database.info(`Saved CSV template to ${fileName}`)
      return { kind: 'saved', fileName }
    } catch (error) {
      AppLogger.database.error(`Failed to save CSV template: ${errorText(error)}`)
      return { kind: 'failed', message: errorText(error) }
    }
  })

  ipcMain.handle(IpcChannel.csvUpload, async (): Promise<CsvUploadResult> => {
    pendingCsv = undefined
    const result = await showOpen(windows.control, {
      properties: ['openFile'],
      filters: [{ name: t('new_game.csv.file_filter'), extensions: ['csv', 'txt'] }],
    })
    const filePath = result.filePaths[0]
    if (result.canceled || filePath === undefined) return { kind: 'cancelled' }
    const fileName = path.basename(filePath)
    const { title } = splitFileName(fileName)
    try {
      const bytes = await readFile(filePath)
      const boards = importCsvBoards(bytes, title, loadDeps)
      const warnings = defaultTextWarnings(bytes, t)
      if (warnings.length > 0) {
        AppLogger.database.debug(
          `state: CSV import: ${warnings.length} cell(s) still hold the template's text`,
        )
      }
      pendingCsv = { title, boards }
      AppLogger.database.info(`Imported CSV ${fileName}`)
      const clueCount = boards.reduce(
        (sum, board) =>
          sum + board.categories.reduce((count, category) => count + category.questions.length, 0),
        0,
      )
      return { kind: 'ready', title, clueCount, warnings: warnings.map(issueItem) }
    } catch (error) {
      if (error instanceof CsvImportError) {
        AppLogger.database.info(`CSV ${fileName} has ${error.issues.length} problem(s)`)
        return { kind: 'invalid', issues: error.issues.map(issueItem) }
      }
      AppLogger.database.error(`Failed to read CSV: ${errorText(error)}`)
      return { kind: 'readFailed', message: errorText(error) }
    }
  })

  ipcMain.handle(IpcChannel.csvSaveAndPlay, async (): Promise<CsvSaveAndPlayResult> => {
    const pending = pendingCsv
    if (pending === undefined) return { kind: 'cancelled' }
    const result = await showSave(windows.control, {
      defaultPath: defaultJsonFilename(pending.title),
      filters: [{ name: t('create.file_filter.json'), extensions: ['json'] }],
    })
    if (result.canceled || result.filePath === '') {
      return { kind: 'cancelled' }
    }
    const filePath = pathForFormat(result.filePath, 'json')
    try {
      await writeFile(filePath, writeJsonBoard(pending.boards, pending.title))
      await recents.note(filePath)
      AppLogger.database.info(`Saved imported board ${path.basename(filePath)}`)
    } catch (error) {
      AppLogger.database.error(`Failed to save imported board: ${errorText(error)}`)
      return { kind: 'failed', message: errorText(error) }
    }
    pendingCsv = undefined
    host.startGame(pending.boards)
    return { kind: 'started' }
  })

  return {
    interceptQuit,
    openNew: () => {
      void openInEditor({ kind: 'new' })
    },
    editDraft: (draft) => {
      session.edit({ draft, isExisting: true })
      showEditor()
    },
    hasUnsavedEdits: () => session.hasUnsavedEdits && windows.isOpen('editor'),
  }
}
