/**
 * The IPC contract between main and the windows (PORTING.md §3.1). Type-only: main validates
 * every payload it receives with the zod schemas in `main/ipc/schemas.ts`.
 *
 * State flows one way. Main owns the game and sends the whole `AppView` to every window on each
 * change; windows send `AppIntent`s and never keep a copy of game state.
 */
import type { BoardDraft } from '../core/board/boardDraft'
import type { CommandAvailability } from '../core/game/commandAvailability'
import type { GameStoreState, ScoreReason } from '../core/game/gameStore'
import type { LogCategory, LogLevel } from '../core/logging/logEntry'
import type { BoardDirection, BoardPosition } from '../core/model/boardNavigator'
import type { SoundEffect } from '../core/sound/soundEffect'
import type { MusicCue } from '../core/sound/soundCue'
import type { Soundtrack } from '../core/sound/soundtrack'

export const IpcChannel = {
  /** main → window: `AppView`, on every change and once on subscribe. */
  view: 'app:view',
  /** window → main (send): ask for the current view. */
  subscribe: 'app:subscribe',
  /** window → main (send): an `AppIntent`. */
  intent: 'app:intent',
  /** window → main (invoke): the encoded bytes of a question's picture. */
  questionImage: 'game:questionImage',
  /** window → main (invoke): the built-in games for the picker. */
  builtInGames: 'launch:builtInGames',
  /** window → main (invoke): pick a board file and start it. */
  playFile: 'launch:playFile',
  /** window → main (send): one `RendererLogEntry`. */
  log: 'log:write',
  /** main → Control window: a `SoundCommand`. */
  sound: 'sound:command',
  /** main → Settings window: `SettingsView`, on every change and once on subscribe. */
  settingsView: 'settings:view',
  /** window → main (send): ask for the current settings view. */
  settingsSubscribe: 'settings:subscribe',
  /** window → main (send): a `SettingsIntent`. */
  settingsIntent: 'settings:intent',
  /** window → main (send): open the Settings window, or bring it forward. */
  openSettings: 'window:openSettings',
  /** Control → main (invoke): an `EditorOpenRequest`; returns an `EditorOpenResult`. */
  editorOpen: 'editor:open',
  /** editor → main (invoke): the queued `EditorLoad`, or undefined. */
  editorTakePending: 'editor:takePending',
  /** main → editor: a board was queued while the editor is open; take it. */
  editorLoadQueued: 'editor:loadQueued',
  /** editor → main (send): whether the editor has unsaved edits. */
  editorSetDirty: 'editor:setDirty',
  /** editor → main (invoke): pick and import a picture; returns an `EditorImageResult`. */
  editorPickImage: 'editor:pickImage',
  /** editor → main (invoke): an `EditorSaveRequest`; returns an `EditorSaveResult`. */
  editorSave: 'editor:save',
  /** editor → main (send): start the game just saved, then close the editor. */
  editorPlayNow: 'editor:playNow',
  /** editor → main (send): close the editor window (after Not Now). */
  editorClose: 'editor:close',
  /** main → editor: an `EditorCloseReason`; the user tried to close or quit with unsaved edits. */
  editorCloseRequest: 'editor:closeRequest',
  /** editor → main (send): `{ proceed }`, the answer to a close request. */
  editorCloseResolved: 'editor:closeResolved',
  /** Control → main (invoke): save the CSV template; returns a `CsvTemplateResult`. */
  csvSaveTemplate: 'csv:saveTemplate',
  /** Control → main (invoke): pick a CSV file and import it; returns a `CsvUploadResult`. */
  csvUpload: 'csv:upload',
  /** Control → main (invoke): save the imported CSV board as JSON and play it. */
  csvSaveAndPlay: 'csv:saveAndPlay',
  /** main → window: a `WindowMenuCommand` the focused (or Control) window carries out. */
  menuCommand: 'menu:command',
  /** editor → main (send): `UndoMenuState` for Edit ▸ Undo / Redo. */
  editorUndoState: 'editor:undoState',
  /** window → main (send): open the Keyboard Shortcuts window, or bring it forward. */
  openShortcuts: 'window:openShortcuts',
  /** main → Control: a `BoardOpenPrompt` (File ▸ Import Board…, Open Recent, the OS). */
  boardOpenPrompt: 'boardOpen:prompt',
  /** Control → main (send): ask for the open board-open question, if any (sent on mount). */
  boardOpenSubscribe: 'boardOpen:subscribe',
  /** Control → main (send): a `BoardOpenAnswer`. */
  boardOpenAnswer: 'boardOpen:answer',
  /** window → main (send): open the Logs window, or bring it forward. */
  openLogs: 'window:openLogs',
  /** main → Logs window: a `LogsUpdate`, a snapshot on subscribe then appended batches. */
  logsView: 'logs:view',
  /** Logs window → main (send): start receiving `LogsUpdate`s. */
  logsSubscribe: 'logs:subscribe',
  /** Logs window → main (invoke): the earlier runs, newest first (`LogRunView[]`). */
  logsListRuns: 'logs:listRuns',
  /** Logs window → main (invoke): the lines of one earlier run (`LogLine[]`). */
  logsReadRun: 'logs:readRun',
  /** Logs window → main (invoke): build and save the export zip; returns a `LogsExportResult`. */
  logsExport: 'logs:export',
} as const

/** A summary of the auto-save, for the launch screen's resume banner. */
export interface SavedGameSummary {
  readonly roundTitle: string
  /** 0-based. */
  readonly round: number
  readonly roundCount: number
  readonly teamCount: number
}

/** The phone buzzers, as the Control and Display windows render them (main's `BuzzerState`). */
export interface BuzzerView {
  readonly isRunning: boolean
  /** A self-hosted server dropped and the app is reconnecting; the PIN stays valid. */
  readonly isReconnecting: boolean
  /** The Game PIN, shown on screen. Empty while not running. Never logged. */
  readonly joinCode: string
  /** The full join link with `?code=`, for the QR code and Copy. */
  readonly joinUrl?: string
  /** The page address without the code, shown next to the PIN. */
  readonly baseUrl?: string
  /** The join link as a PNG data URL. */
  readonly qrDataUrl?: string
  /** Why the server isn't running, already translated. */
  readonly startError?: string
  /** Phones that joined with the PIN. */
  readonly connectedCount: number
  readonly claimedTeamIds: readonly string[]
  /** Teams that had a phone this session and lost it. */
  readonly disconnectedTeamIds: readonly string[]
  readonly firstBuzzTeamId?: string
  readonly isJoinScreenOnDisplay: boolean
}

/** Everything a window draws. Question pictures are sent without their bytes. */
export interface AppView {
  /** True from picking a board until Complete Game (Macpardy `hasSelectedGame`). */
  readonly hasSelectedGame: boolean
  readonly game: GameStoreState
  readonly availability: CommandAvailability
  /** Only while no game is selected. */
  readonly savedGame: SavedGameSummary | undefined
  readonly walkthroughPresented: boolean
  readonly buzzer: BuzzerView
}

export interface BuiltInGameItem {
  readonly id: string
  readonly title: string
}

/** A board load problem, already translated. */
export interface LoadProblemItem {
  readonly location?: string
  readonly message: string
}

export type PlayFileResult =
  | { readonly kind: 'started' }
  | { readonly kind: 'cancelled' }
  | {
      readonly kind: 'failed'
      readonly fileName: string
      readonly problems: readonly LoadProblemItem[]
    }

/** Every game action a window can ask for. One per `GameStore` / `GameHost` method. */
export type AppIntent =
  // Launch
  | { readonly type: 'playBuiltIn'; readonly gameId: string }
  | { readonly type: 'resumeSavedGame' }
  | { readonly type: 'discardSavedGame' }
  | { readonly type: 'completeGame' }
  | { readonly type: 'showDisplay' }
  | { readonly type: 'requestWalkthrough' }
  | { readonly type: 'finishWalkthrough' }
  // Setup
  | { readonly type: 'addTeam' }
  | { readonly type: 'removeTeam'; readonly teamId: string }
  | { readonly type: 'renameTeam'; readonly teamId: string; readonly name: string }
  | { readonly type: 'setTeamColor'; readonly teamId: string; readonly color: string }
  | { readonly type: 'startGame' }
  // Board
  | { readonly type: 'selectQuestion'; readonly questionId: string; readonly categoryTitle: string }
  | { readonly type: 'moveHighlight'; readonly direction: BoardDirection }
  | { readonly type: 'highlightTile'; readonly position: BoardPosition }
  | { readonly type: 'openHighlightedQuestion' }
  | { readonly type: 'finishBoardIntro' }
  | { readonly type: 'advanceRound' }
  | { readonly type: 'showFinalOpenpardy' }
  // Clue
  | { readonly type: 'submitDailyDoubleWager'; readonly teamId: string; readonly wager: number }
  | { readonly type: 'revealAnswer' }
  | { readonly type: 'showBoard' }
  | { readonly type: 'judgeResponse'; readonly teamId: string; readonly isCorrect: boolean }
  // Scores
  | {
      readonly type: 'adjustScore'
      readonly teamId: string
      readonly amount: number
      readonly reason: ScoreReason
    }
  | { readonly type: 'resetScore'; readonly teamId: string }
  | { readonly type: 'undoScore' }
  | { readonly type: 'redoScore' }
  // Timer
  | { readonly type: 'startTimer' }
  | { readonly type: 'pauseTimer' }
  | { readonly type: 'toggleTimer' }
  | { readonly type: 'resetTimer' }
  | { readonly type: 'addTimerSeconds'; readonly seconds: number }
  // Final
  | { readonly type: 'setFinalWager'; readonly teamId: string; readonly amount: number }
  | { readonly type: 'clearFinalWager'; readonly teamId: string }
  | { readonly type: 'revealFinalOpenpardyQuestion' }
  | { readonly type: 'revealFinalAnswer'; readonly teamId: string | null }
  // Buzzers
  | { readonly type: 'buzzerRemovePhone'; readonly teamId: string }
  | { readonly type: 'buzzerSetJoinScreen'; readonly visible: boolean }
  | { readonly type: 'buzzerCopyJoinLink' }
  | { readonly type: 'buzzerRestart' }
  // Settings
  | { readonly type: 'setBuzzersEnabled'; readonly enabled: boolean }

export type AppIntentType = AppIntent['type']

/** A log line from a renderer. Main stamps the time and writes it to `AppLogger`. */
export interface RendererLogEntry {
  readonly level: LogLevel
  readonly category: LogCategory
  readonly message: string
  readonly team?: string
  readonly remote?: string
}

/** A log line as the Logs window gets it: `id` is unique within its source. */
export interface LogLine {
  readonly id: string
  /** Epoch milliseconds. */
  readonly at: number
  readonly level: LogLevel
  readonly category: LogCategory
  readonly message: string
  readonly team?: string
  readonly remote?: string
}

/** The live log, pushed to the Logs window. */
export type LogsUpdate =
  | { readonly type: 'snapshot'; readonly lines: readonly LogLine[] }
  | { readonly type: 'append'; readonly lines: readonly LogLine[] }

/** An earlier launch's log file, for the Run picker. */
export interface LogRunView {
  readonly fileName: string
  /** Launch time, epoch milliseconds. */
  readonly startedAt: number
}

export type LogsExportResult =
  | { readonly status: 'saved'; readonly fileName: string }
  | { readonly status: 'cancelled' }
  | { readonly status: 'failed'; readonly message: string }

/** What the Control window's sound player should do. */
export type SoundCommand =
  | { readonly kind: 'play'; readonly effect: SoundEffect; readonly fromSeconds: number }
  | { readonly kind: 'stop'; readonly effect: SoundEffect }
  | { readonly kind: 'stopAll' }
  /** Which loop the game wants now; null for none. */
  | { readonly kind: 'music'; readonly music: MusicCue | null }

/** Where the buzzer server runs. */
export type BuzzerServerModeView = 'builtIn' | 'external'

/** A setting's valid range, for steppers. */
export interface SettingRange {
  readonly min: number
  readonly max: number
  readonly step: number
}

/** What the Settings window draws. The host token is never in it: only whether one is saved. */
export interface SettingsView {
  readonly sound: {
    readonly effectsEnabled: boolean
    readonly musicEnabled: boolean
    readonly soundtrack: Soundtrack
    /** The music while teams write their Final Openpardy answers. */
    readonly finalSoundtrack: Soundtrack
    /** 0…1. */
    readonly musicVolume: number
    /** The track playing as a preview (the board music waits meanwhile), if any. */
    readonly previewing: Soundtrack | null
    /** The host's own track (`Soundtrack` `custom`) and where the Control window plays it. */
    readonly customTrack: { readonly name: string; readonly url: string } | null
  }
  readonly game: {
    readonly questionTimerSeconds: number
    readonly questionTimerRange: SettingRange
    readonly finalTimerSeconds: number
    readonly finalTimerRange: SettingRange
    readonly responseSeconds: number
    readonly responseRange: SettingRange
    readonly defaultTeamCount: number
    readonly teamCountRange: SettingRange
    /** One per team slot (the max count); '' means the built-in "Team N". */
    readonly teamNames: readonly string[]
    readonly teamNameMaxLength: number
  }
  readonly display: {
    readonly animationsEnabled: boolean
  }
  readonly buzzers: {
    readonly enabled: boolean
    readonly port: number
    readonly portRange: { readonly min: number; readonly max: number }
    readonly serverMode: BuzzerServerModeView
    /** The address as typed, saved on commit. */
    readonly externalServerURL: string
    /** Whether the address is usable (https, or http on loopback). */
    readonly externalServerURLValid: boolean
    readonly hasSavedToken: boolean
    /** False where no OS keystore can encrypt the token (Linux without a keyring). */
    readonly canSaveToken: boolean
  }
}

/** A change the Settings window asks for. Main clamps and checks every value. */
export type SettingsIntent =
  | { readonly type: 'setSoundEffectsEnabled'; readonly enabled: boolean }
  | { readonly type: 'setMusicEnabled'; readonly enabled: boolean }
  | { readonly type: 'setSoundtrack'; readonly track: Soundtrack }
  | { readonly type: 'setFinalSoundtrack'; readonly track: Soundtrack }
  /** Sent while a volume slider moves; `done` on release, which is when it's logged. */
  | { readonly type: 'setMusicVolume'; readonly volume: number; readonly done: boolean }
  /** Plays `track` once through, or stops it if it's the one previewing. */
  | { readonly type: 'togglePreview'; readonly track: Soundtrack }
  /** The preview ended, or the screen showing it closed. */
  | { readonly type: 'stopPreview' }
  /** Opens a file picker in main, copies the file in and chooses it. */
  | { readonly type: 'addCustomTrack' }
  | { readonly type: 'removeCustomTrack' }
  | { readonly type: 'setQuestionTimerSeconds'; readonly seconds: number }
  | { readonly type: 'setFinalTimerSeconds'; readonly seconds: number }
  | { readonly type: 'setResponseSeconds'; readonly seconds: number }
  | { readonly type: 'setDefaultTeamCount'; readonly count: number }
  /** `index` is 0-based; an empty name goes back to "Team N". */
  | { readonly type: 'setTeamName'; readonly index: number; readonly name: string }
  | { readonly type: 'setAnimationsEnabled'; readonly enabled: boolean }
  | { readonly type: 'setBuzzersEnabled'; readonly enabled: boolean }
  | { readonly type: 'setBuzzerPort'; readonly port: number }
  | { readonly type: 'setBuzzerServerMode'; readonly mode: BuzzerServerModeView }
  | { readonly type: 'setExternalServerURL'; readonly url: string }
  /** The token travels only this way, window → main, and is never sent back. */
  | { readonly type: 'setHostToken'; readonly token: string }
  | { readonly type: 'removeHostToken' }

// MARK: - Menus

/**
 * What a menu item asks a window to do. Undo / Redo go to the focused window, which knows
 * whether a text field has focus; Buzzers… opens the Control window's popover.
 */
export type WindowMenuCommand =
  { readonly type: 'undo' } | { readonly type: 'redo' } | { readonly type: 'toggleBuzzers' }

/** Edit ▸ Undo / Redo for a window with its own steps (the editor). */
export interface UndoMenuStateView {
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly undoName?: string
  readonly redoName?: string
}

// MARK: - Opening boards (File ▸ Import Board…, Open Recent, the OS)

/** A question the Control window asks about a board being opened (Macpardy `BoardOpenDialogs`). */
export type BoardOpenPrompt =
  /** Play / Edit / Cancel. */
  | { readonly kind: 'choose'; readonly id: number; readonly fileName: string }
  /** Play was picked while a game is running: End Game and Open / Cancel. */
  | { readonly kind: 'confirmReplace'; readonly id: number; readonly fileName: string }
  /** Edit was picked while the editor has unsaved changes: Replace Changes / Cancel. */
  | { readonly kind: 'confirmDiscardEdits'; readonly id: number; readonly fileName: string }
  | {
      readonly kind: 'loadError'
      readonly fileName: string
      readonly problems: readonly LoadProblemItem[]
    }

export interface BoardOpenAnswer {
  readonly id: number
  /** `confirm` answers the two confirmations; `play` / `edit` answer `choose`. */
  readonly choice: 'play' | 'edit' | 'confirm' | 'cancel'
}

// MARK: - Board editor

/** A board for the editor to show. */
export interface EditorLoad {
  readonly draft: BoardDraft
  /** An existing board (from a file or a built-in), as opposed to a new one. */
  readonly isExisting: boolean
  /** The file name to suggest when saving (copies of built-in games). */
  readonly suggestedFilename?: string
}

/** What the Control window asks the editor to open. */
export type EditorOpenRequest =
  | { readonly kind: 'new' }
  | { readonly kind: 'builtIn'; readonly gameId: string; readonly force: boolean }
  | { readonly kind: 'file'; readonly force: boolean }

export type EditorOpenResult =
  | { readonly kind: 'opened' }
  | { readonly kind: 'cancelled' }
  /** The editor has unsaved edits; ask, then send the request again with `force`. */
  | { readonly kind: 'needsConfirmReplace' }
  | {
      readonly kind: 'failed'
      readonly fileName: string
      readonly problems: readonly LoadProblemItem[]
    }

export type EditorImageResult =
  | { readonly kind: 'imported'; readonly data: Uint8Array; readonly fileExtension: 'png' | 'jpg' }
  | { readonly kind: 'cancelled' }
  /** Already translated. */
  | { readonly kind: 'failed'; readonly message: string }

export type EditorSaveFormat = 'package' | 'json'

export interface EditorSaveRequest {
  readonly draft: BoardDraft
  readonly format: EditorSaveFormat
  readonly suggestedFilename?: string
}

export type EditorSaveResult =
  | { readonly kind: 'saved'; readonly fileName: string }
  | { readonly kind: 'cancelled' }
  /** `message` is the error's text, shown in the Save failed alert. */
  | { readonly kind: 'failed'; readonly message: string }

/** What the user was doing when they had unsaved edits. */
export type EditorCloseReason = 'closeWindow' | 'quitApp'

// MARK: - New Game from CSV

export type CsvTemplateResult =
  | { readonly kind: 'saved'; readonly fileName: string }
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'failed'; readonly message: string }

/** A CSV problem or warning, already translated. */
export interface CsvIssueItem {
  readonly location?: string
  readonly message: string
}

export type CsvUploadResult =
  | { readonly kind: 'cancelled' }
  /** Nothing was imported. */
  | { readonly kind: 'invalid'; readonly issues: readonly CsvIssueItem[] }
  | { readonly kind: 'readFailed'; readonly message: string }
  /** Main keeps the boards until Save and Play. */
  | {
      readonly kind: 'ready'
      readonly title: string
      readonly clueCount: number
      /** Cells that still hold the template's text. */
      readonly warnings: readonly CsvIssueItem[]
    }

export type CsvSaveAndPlayResult =
  | { readonly kind: 'started' }
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'failed'; readonly message: string }
