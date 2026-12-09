// Where the buzzer server runs, as seen by `BuzzerState` (Macpardy `BuzzerBackend`). The built-in
// server is `EmbeddedBackend`; a self-hosted server is a second implementation. `BuzzerState`
// keeps the game's latest buzzer state and replays it into a backend after `start()` (its resync
// step), so a backend only forwards commands and reports room events.

import type { BuzzerMode } from '../../core/buzzer/engine'
import type { FinalAnswerWindow } from '../../core/buzzer/finalAnswerBook'
import type { BuzzerTeam } from '../../core/buzzer/messages'
import type { BuzzerRoomEvent } from '../../core/buzzer/room/BuzzerRoomEvent'
import type { TranslationArg, TranslationKey } from '../../core/i18n/translator'
import { t } from '../i18n'

/** What a backend hands back once phones can join. */
export interface BuzzerBackendSession {
  /** The Game PIN phones enter. The backend owns it. */
  readonly joinCode: string
  /** The page address without the code, shown as text next to the Game PIN. */
  readonly baseUrl: string
  /** The full join link (with `?code=`), for the QR code and Copy. */
  readonly joinUrl: string
  /** Everything the room reports, in order, until the backend stops. Returns an unsubscribe. */
  onEvent(listener: (event: BuzzerRoomEvent) => void): () => void
}

/** Whether the backend can reach its server right now. Only a remote backend leaves `connected`. */
export type BuzzerConnectionStatus =
  | { readonly kind: 'connected' }
  | { readonly kind: 'reconnecting' }
  | { readonly kind: 'ended'; readonly reason: string }

/**
 * A buzzer server the app can start, stop and send game changes to. Commands sent while the
 * backend isn't running are dropped; `BuzzerState` resyncs after `start()`.
 */
export interface BuzzerBackend {
  /** Called when the connection to the server changes. */
  onStatusChange: ((status: BuzzerConnectionStatus) => void) | undefined

  /** Starts a new session with a new Game PIN. Rejects with a `BuzzerBackendError`. */
  start(): Promise<BuzzerBackendSession>
  /** Ends the session: joined phones get `sessionEnded`, then the server stops. */
  stop(): Promise<void>

  updateTeams(teams: readonly BuzzerTeam[]): void
  updateScores(scores: Readonly<Record<string, number>>): void
  setBuzzerMode(mode: BuzzerMode): void
  markWrong(teamId: string): void
  markCorrect(): void
  setResponseTimer(teamId: string | undefined, seconds: number): void
  openWagering(
    limits: Readonly<Record<string, number>>,
    wagers: Readonly<Record<string, number>>,
  ): void
  closeWagering(): void
  setWager(teamId: string, amount: number | undefined): void
  setAnswering(window: FinalAnswerWindow, answers: Readonly<Record<string, string>>): void
  removePhone(teamId: string): void
  /** Sends the game phase to every phone (`state` message). Macpardy never calls it yet. */
  broadcastPhase(phase: string): void
}

/** Why a backend couldn't start; `message` is the text shown to the host. */
export class BuzzerBackendError extends Error {
  constructor(
    readonly key: TranslationKey,
    readonly args: readonly TranslationArg[] = [],
  ) {
    super(t(key, args))
    this.name = 'BuzzerBackendError'
  }

  static noLocalAddress(): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.no_local_address')
  }

  static listenerFailed(port: number, detail: string): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.start_failed', [port, detail])
  }

  /** Self-hosted server: no usable server address or no host token in Settings. */
  static notConfigured(): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.not_configured')
  }

  /** The server refused the host token. */
  static badToken(): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.bad_token')
  }

  /** Too many wrong tokens from this computer; try again later. */
  static rateLimited(): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.rate_limited')
  }

  /** The app and the server don't speak the same host protocol version. */
  static unsupportedVersion(): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.unsupported_version')
  }

  /** The server has no room for another game. */
  static serverFull(): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.server_full')
  }

  /** Taking a room back after a drop: the server no longer has it. */
  static roomNotFound(): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.room_ended')
  }

  /** The server couldn't be reached or didn't answer. */
  static unreachable(detail: string): BuzzerBackendError {
    return new BuzzerBackendError('control.buzzer.error.unreachable', [detail])
  }

  /** Whether this is `unreachable`: worth retrying while reconnecting. */
  get isUnreachable(): boolean {
    return this.key === 'control.buzzer.error.unreachable'
  }
}
