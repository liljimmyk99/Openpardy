/**
 * The API the preload exposes as `window.openpardy`. Type-only: the IPC contract lives in
 * src/shared so main, preload and renderer agree on it.
 */
import type {
  AppIntent,
  BoardOpenAnswer,
  BoardOpenPrompt,
  UndoMenuStateView,
  WindowMenuCommand,
  CsvSaveAndPlayResult,
  CsvTemplateResult,
  CsvUploadResult,
  EditorCloseReason,
  EditorImageResult,
  EditorLoad,
  EditorOpenRequest,
  EditorOpenResult,
  EditorSaveRequest,
  EditorSaveResult,
  AppView,
  BuiltInGameItem,
  PlayFileResult,
  LogLine,
  LogRunView,
  LogsExportResult,
  LogsUpdate,
  RendererLogEntry,
  SettingsIntent,
  SettingsView,
  SoundCommand,
} from './ipc'

export interface OpenpardyApi {
  /** `process.platform` of the host: `darwin`, `win32` or `linux`. */
  readonly platform: string
  readonly app: {
    /** Calls `listener` with the current view now and on every change. Returns unsubscribe. */
    subscribe(listener: (view: AppView) => void): () => void
    send(intent: AppIntent): void
  }
  readonly game: {
    /** The picture's encoded bytes, or undefined when it has none or it wasn't in the file. */
    questionImage(questionId: string): Promise<Uint8Array | undefined>
  }
  readonly launch: {
    builtInGames(): Promise<readonly BuiltInGameItem[]>
    /** Shows the open panel and starts the chosen board. */
    playFile(): Promise<PlayFileResult>
  }
  readonly editor: {
    /** Control: opens a new board, a built-in copy or a file in the editor. */
    open(request: EditorOpenRequest): Promise<EditorOpenResult>
    /** Editor: the queued board, once. */
    takePending(): Promise<EditorLoad | undefined>
    /** Editor: calls `listener` when a board is queued while the editor is open. */
    onLoadQueued(listener: () => void): () => void
    setDirty(dirty: boolean): void
    pickImage(): Promise<EditorImageResult>
    save(request: EditorSaveRequest): Promise<EditorSaveResult>
    /** Starts the game just saved and closes the editor. */
    playNow(): void
    /** Closes the editor window without asking. */
    close(): void
    /** Calls `listener` when the user closes the window or quits with unsaved edits. */
    onCloseRequest(listener: (reason: EditorCloseReason) => void): () => void
    /** Answers a close request: whether the close or quit goes ahead. */
    resolveClose(proceed: boolean): void
    /** Tells main the editor's Undo / Redo steps, for the Edit menu. */
    setUndoState(state: UndoMenuStateView): void
  }
  readonly csv: {
    saveTemplate(): Promise<CsvTemplateResult>
    upload(): Promise<CsvUploadResult>
    saveAndPlay(): Promise<CsvSaveAndPlayResult>
  }
  readonly sound: {
    onCommand(listener: (command: SoundCommand) => void): () => void
  }
  readonly settings: {
    /** Calls `listener` with the current settings now and on every change. Returns unsubscribe. */
    subscribe(listener: (view: SettingsView) => void): () => void
    send(intent: SettingsIntent): void
    /** Opens the Settings window, or brings it forward. */
    open(): void
  }
  readonly menu: {
    /** Calls `listener` when a menu item asks this window to act (Undo, Redo, Buzzers…). */
    onCommand(listener: (command: WindowMenuCommand) => void): () => void
  }
  readonly shortcuts: {
    /** Opens the Keyboard Shortcuts window, or brings it forward. */
    open(): void
  }
  readonly boardOpen: {
    /** Control: calls `listener` with each question about a board being opened. */
    subscribe(listener: (prompt: BoardOpenPrompt) => void): () => void
    answer(answer: BoardOpenAnswer): void
  }
  readonly logs: {
    /** Opens the Logs window, or brings it forward. */
    open(): void
    /** Logs window: calls `listener` with a snapshot of the live log, then each new batch. */
    subscribe(listener: (update: LogsUpdate) => void): () => void
    /** Earlier launches' logs, newest first (this launch left out). */
    listRuns(): Promise<readonly LogRunView[]>
    readRun(fileName: string): Promise<readonly LogLine[]>
    /** Builds the zip and shows the save panel. */
    exportLogs(): Promise<LogsExportResult>
  }
  log(entry: RendererLogEntry): void
}
