/**
 * The IPC contract between main and the windows (PORTING.md §3.1). Type-only: main validates
 * every payload it receives with the zod schemas in `main/ipc/schemas.ts`.
 *
 * State flows one way. Main owns the game and sends the whole `AppView` to every window on each
 * change; windows send `AppIntent`s and never keep a copy of game state.
 */
import type { CommandAvailability } from '../core/game/commandAvailability'
import type { GameStoreState, ScoreReason } from '../core/game/gameStore'
import type { LogCategory, LogLevel } from '../core/logging/logEntry'
import type { BoardDirection, BoardPosition } from '../core/model/boardNavigator'
import type { SoundEffect } from '../core/sound/soundEffect'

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

/** What the Control window's sound player should do (played from #7 on). */
export type SoundCommand =
  | { readonly kind: 'play'; readonly effect: SoundEffect; readonly fromSeconds: number }
  | { readonly kind: 'stop'; readonly effect: SoundEffect }
  | { readonly kind: 'stopAll' }
  | { readonly kind: 'music'; readonly on: boolean }

/** Where the buzzer server runs. */
export type BuzzerServerModeView = 'builtIn' | 'external'

/**
 * What the Settings window draws. The host token is never in it: only whether one is saved.
 * (Game and Sound panes join with #7.)
 */
export interface SettingsView {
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
  | { readonly type: 'setBuzzersEnabled'; readonly enabled: boolean }
  | { readonly type: 'setBuzzerPort'; readonly port: number }
  | { readonly type: 'setBuzzerServerMode'; readonly mode: BuzzerServerModeView }
  | { readonly type: 'setExternalServerURL'; readonly url: string }
  /** The token travels only this way, window → main, and is never sent back. */
  | { readonly type: 'setHostToken'; readonly token: string }
  | { readonly type: 'removeHostToken' }
