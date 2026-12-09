/**
 * The API the preload exposes as `window.openpardy`. Type-only: the IPC contract lives in
 * src/shared so main, preload and renderer agree on it.
 */
import type {
  AppIntent,
  AppView,
  BuiltInGameItem,
  PlayFileResult,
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
  log(entry: RendererLogEntry): void
}
