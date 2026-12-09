// The app's buzzer state in main (Macpardy `BuzzerState`): starts and stops a backend, keeps
// the game's latest buzzer state so it can replay it into a new or reconnected backend, and
// turns room events into state the windows render. `GameHost` drives it; windows only see its
// snapshot in `AppView.buzzer`.
//
// Content rule: the Game PIN and Final answers are never logged. Answers log their length.

import type { BuzzerMode } from '../../core/buzzer/engine'
import type { AnswerSubmission, FinalAnswerWindow } from '../../core/buzzer/finalAnswerBook'
import type { WagerSubmission } from '../../core/buzzer/finalWagerBook'
import type { BuzzerTeam } from '../../core/buzzer/messages'
import type { BuzzerRoomEvent } from '../../core/buzzer/room/BuzzerRoomEvent'
import type { Logger } from '../../core/logging/logger'
import { lengthOf, logLabel } from '../../core/logging/verbose'
import type { BuzzerView } from '../../shared/ipc'
import { t } from '../i18n'
import { AppLogger } from '../logging/AppLogger'
import { SerialQueue } from '../util/SerialQueue'
import type { BuzzerBackend, BuzzerConnectionStatus } from './BuzzerBackend'

export interface BuzzerStateDeps {
  /** Makes the backend for each start (built-in or self-hosted, from Settings). */
  readonly createBackend: () => BuzzerBackend
  /** Whether buzzers are turned on in Settings, read at every start. */
  readonly enabled: () => boolean
  /** Renders the join link as a QR code; left out in tests that don't need it. */
  readonly qrCode?: (url: string) => Promise<string>
  readonly logger?: Logger
}

type Listener = () => void

export class BuzzerState {
  readonly #deps: BuzzerStateDeps
  readonly #log: Logger
  readonly #queue = new SerialQueue()
  readonly #listeners = new Set<Listener>()
  #backend: BuzzerBackend | undefined
  #unsubscribe: (() => void) | undefined

  #joinCode = ''
  #joinUrl: string | undefined
  #baseUrl: string | undefined
  #qrDataUrl: string | undefined
  #connectedCount = 0
  #isRunning = false
  #isReconnecting = false
  #startError: string | undefined
  #claimedTeamIds = new Set<string>()
  #everClaimedTeamIds = new Set<string>()
  #firstBuzzTeamId: string | undefined
  #isJoinScreenOnDisplay = false

  // What the game last sent, replayed into a backend after it starts or reconnects.
  #latestTeams: readonly BuzzerTeam[] = []
  #latestScores: Readonly<Record<string, number>> = {}
  #latestMode: BuzzerMode = 'disabled'
  #wageringLimits: Readonly<Record<string, number>> | undefined
  #wageringWagers: Record<string, number> = {}
  #answeringWindow: FinalAnswerWindow = 'closed'
  #answeringAnswers: Record<string, string> = {}

  /** A phone submitted a valid Final wager. */
  onWagerSubmitted: ((submission: WagerSubmission) => void) | undefined
  /** A phone saved a Final answer. */
  onAnswerSubmitted: ((submission: AnswerSubmission) => void) | undefined
  /** The first buzz changed (a team won the buzz, or the buzz was cleared). */
  onFirstBuzz: ((teamId: string | undefined) => void) | undefined

  constructor(deps: BuzzerStateDeps) {
    this.#deps = deps
    this.#log = deps.logger ?? AppLogger.buzzer
  }

  // MARK: Reading

  get joinCode(): string {
    return this.#joinCode
  }
  get joinUrl(): string | undefined {
    return this.#joinUrl
  }
  get baseUrl(): string | undefined {
    return this.#baseUrl
  }
  get connectedCount(): number {
    return this.#connectedCount
  }
  get isRunning(): boolean {
    return this.#isRunning
  }
  get isReconnecting(): boolean {
    return this.#isReconnecting
  }
  get startError(): string | undefined {
    return this.#startError
  }
  get claimedTeamIds(): ReadonlySet<string> {
    return this.#claimedTeamIds
  }
  /** Teams that had a phone this session and lost it. */
  get disconnectedTeamIds(): ReadonlySet<string> {
    return new Set([...this.#everClaimedTeamIds].filter((id) => !this.#claimedTeamIds.has(id)))
  }
  get firstBuzzTeamId(): string | undefined {
    return this.#firstBuzzTeamId
  }
  get isJoinScreenOnDisplay(): boolean {
    return this.#isJoinScreenOnDisplay
  }

  /** What the windows render. The PIN is shown on screen, so it is sent, but never logged. */
  view(): BuzzerView {
    return {
      isRunning: this.#isRunning,
      isReconnecting: this.#isReconnecting,
      joinCode: this.#joinCode,
      ...(this.#joinUrl === undefined ? {} : { joinUrl: this.#joinUrl }),
      ...(this.#baseUrl === undefined ? {} : { baseUrl: this.#baseUrl }),
      ...(this.#qrDataUrl === undefined ? {} : { qrDataUrl: this.#qrDataUrl }),
      ...(this.#startError === undefined ? {} : { startError: this.#startError }),
      connectedCount: this.#connectedCount,
      claimedTeamIds: [...this.#claimedTeamIds],
      disconnectedTeamIds: [...this.disconnectedTeamIds],
      ...(this.#firstBuzzTeamId === undefined ? {} : { firstBuzzTeamId: this.#firstBuzzTeamId }),
      isJoinScreenOnDisplay: this.#isJoinScreenOnDisplay,
    }
  }

  /** Called after every change the windows should see. Returns an unsubscribe. */
  onChange(listener: Listener): () => void {
    this.#listeners.add(listener)
    return () => {
      this.#listeners.delete(listener)
    }
  }

  // MARK: Game → phones

  syncTeams(teams: readonly BuzzerTeam[]): void {
    this.#latestTeams = teams
    this.#backend?.updateTeams(teams)
  }

  syncScores(scores: Readonly<Record<string, number>>): void {
    this.#latestScores = scores
    this.#backend?.updateScores(scores)
  }

  setMode(mode: BuzzerMode): void {
    this.#log.change('BuzzerState.mode', logLabel(this.#latestMode), logLabel(mode))
    this.#latestMode = mode
    this.#backend?.setBuzzerMode(mode)
  }

  teamAnsweredWrong(teamId: string): void {
    this.#log.state(
      `Buzzer lockout: ${this.#teamLabel(teamId)} answered wrong; other teams re-armed`,
      { team: this.#teamName(teamId) },
    )
    this.#backend?.markWrong(teamId)
  }

  teamAnsweredCorrect(): void {
    this.#log.state('Buzzers stopped: correct answer')
    this.#backend?.markCorrect()
  }

  setResponseTimer(teamId: string | undefined, seconds: number): void {
    if (teamId === undefined) {
      this.#log.state("Phones' response countdown stopped")
    } else {
      this.#log.state(
        `Phones' response countdown started: ${this.#teamLabel(teamId)}, ${Math.trunc(seconds)}s`,
        { team: this.#teamName(teamId) },
      )
    }
    this.#backend?.setResponseTimer(teamId, seconds)
  }

  openWagering(
    limits: Readonly<Record<string, number>>,
    wagers: Readonly<Record<string, number>>,
  ): void {
    if (!sameRecord(limits, this.#wageringLimits)) {
      const summary = Object.entries(limits)
        .map(([teamId, max]) => `${this.#teamLabel(teamId)} max $${max}`)
        .sort()
        .join(', ')
      this.#log.state(`Final wagering open on phones: ${summary}`)
    }
    this.#wageringLimits = limits
    this.#wageringWagers = { ...wagers }
    this.#backend?.openWagering(limits, wagers)
  }

  closeWagering(): void {
    if (this.#wageringLimits !== undefined) this.#log.state('Final wagering closed on phones')
    this.#wageringLimits = undefined
    this.#wageringWagers = {}
    this.#backend?.closeWagering()
  }

  hostSetWager(teamId: string, amount: number | undefined): void {
    this.#log.change(
      `${this.#teamLabel(teamId)} phone wager (host)`,
      this.#wageringWagers[teamId],
      amount,
      { team: this.#teamName(teamId) },
    )
    const others = Object.fromEntries(
      Object.entries(this.#wageringWagers).filter(([id]) => id !== teamId),
    )
    this.#wageringWagers = amount === undefined ? others : { ...others, [teamId]: amount }
    this.#backend?.setWager(teamId, amount)
  }

  setAnswering(window: FinalAnswerWindow, answers: Readonly<Record<string, string>>): void {
    this.#log.change(
      'BuzzerState.finalAnswering',
      logLabel(this.#answeringWindow),
      logLabel(window),
    )
    this.#answeringWindow = window
    this.#answeringAnswers = window === 'closed' ? {} : { ...answers }
    this.#backend?.setAnswering(window, answers)
  }

  removePhone(teamId: string): void {
    this.#log.state(`Host removed the phone of ${this.#teamLabel(teamId)}`, {
      team: this.#teamName(teamId),
    })
    this.#backend?.removePhone(teamId)
  }

  broadcastPhase(phase: string): void {
    this.#backend?.broadcastPhase(phase)
  }

  setJoinScreenOnDisplay(visible: boolean): void {
    if (visible === this.#isJoinScreenOnDisplay) return
    this.#log.change('BuzzerState.joinScreenOnDisplay', this.#isJoinScreenOnDisplay, visible)
    this.#isJoinScreenOnDisplay = visible
    this.#emit()
  }

  // MARK: Lifecycle

  /** Stops any running session, then starts a new one with a new Game PIN (if enabled). */
  startServer(): Promise<void> {
    return this.#queue.run(async () => {
      await this.#stop()
      this.#startError = undefined
      if (!this.#deps.enabled()) {
        this.#log.info('Buzzer server not started: buzzers are turned off in Settings')
        this.#emit()
        return
      }
      const backend = this.#deps.createBackend()
      backend.onStatusChange = (status) => {
        if (this.#backend === backend) this.#handleStatus(status)
      }
      this.#backend = backend
      let session
      try {
        session = await backend.start()
      } catch (error) {
        this.#startError = error instanceof Error ? error.message : String(error)
        this.#emit()
        return
      }
      this.#joinCode = session.joinCode
      this.#joinUrl = session.joinUrl
      this.#baseUrl = session.baseUrl
      this.#isRunning = true
      this.#log.change('BuzzerState.serverRunning', false, true)
      this.#unsubscribe = session.onEvent((event) => {
        if (this.#backend === backend) this.#handleEvent(event)
      })
      this.resync()
      this.#emit()
      if (this.#deps.qrCode) {
        try {
          this.#qrDataUrl = await this.#deps.qrCode(session.joinUrl)
        } catch (error) {
          this.#log.error(
            `Couldn't draw the QR code: ${error instanceof Error ? error.message : String(error)}`,
          )
        }
        this.#emit()
      }
    })
  }

  /** Ends the session: phones get `sessionEnded`, and everything about the session is cleared. */
  stopServer(): Promise<void> {
    return this.#queue.run(async () => {
      await this.#stop()
      this.#emit()
    })
  }

  /** Replays the game's buzzer state into the backend (after a start or a reconnect). */
  resync(): void {
    const backend = this.#backend
    if (!backend) return
    backend.updateTeams(this.#latestTeams)
    backend.updateScores(this.#latestScores)
    backend.setBuzzerMode(this.#latestMode)
    if (this.#wageringLimits !== undefined) {
      backend.openWagering(this.#wageringLimits, this.#wageringWagers)
    }
    backend.setAnswering(this.#answeringWindow, this.#answeringAnswers)
  }

  async #stop(): Promise<void> {
    this.#unsubscribe?.()
    this.#unsubscribe = undefined
    this.#setFirstBuzz(undefined)
    const backend = this.#backend
    this.#backend = undefined
    if (backend) {
      backend.onStatusChange = undefined
      await backend.stop()
    }
    if (this.#isReconnecting) this.#log.change('BuzzerState.reconnecting', true, false)
    if (this.#isRunning) this.#log.change('BuzzerState.serverRunning', true, false)
    this.#isReconnecting = false
    this.#isRunning = false
    this.#joinCode = ''
    this.#joinUrl = undefined
    this.#baseUrl = undefined
    this.#qrDataUrl = undefined
    this.#setConnectedCount(0)
    this.#setClaimed(new Set())
    this.#everClaimedTeamIds = new Set()
    if (this.#isJoinScreenOnDisplay) this.setJoinScreenOnDisplay(false)
  }

  // MARK: Backend → app

  #handleStatus(status: BuzzerConnectionStatus): void {
    switch (status.kind) {
      case 'connected': {
        const wasReconnecting = this.#isReconnecting
        this.#setReconnecting(false)
        if (wasReconnecting) this.resync()
        break
      }
      case 'reconnecting':
        if (!this.#isRunning) return
        this.#setReconnecting(true)
        break
      case 'ended':
        this.#log.state(`Buzzer room ended: ${status.reason}`)
        this.#setReconnecting(false)
        this.#startError = t('control.buzzer.error.room_ended')
        this.#isRunning = false
        this.#log.change('BuzzerState.serverRunning', true, false)
        break
    }
    this.#emit()
  }

  #handleEvent(event: BuzzerRoomEvent): void {
    switch (event.kind) {
      case 'claimedTeams':
        this.#setClaimed(new Set(event.teamIds))
        for (const id of event.teamIds) this.#everClaimedTeamIds.add(id)
        break
      case 'firstBuzz':
        this.#setFirstBuzz(event.teamId)
        this.onFirstBuzz?.(event.teamId)
        break
      case 'wager': {
        const { teamId, amount } = event.submission
        this.#log.state(`Final wager from phone: ${this.#teamLabel(teamId)} $${amount}`, {
          team: this.#teamName(teamId),
        })
        this.#wageringWagers[teamId] = amount
        this.onWagerSubmitted?.(event.submission)
        break
      }
      case 'answer': {
        const { teamId, answer } = event.submission
        this.#log.state(
          `Final answer from phone: ${this.#teamLabel(teamId)} (${lengthOf(answer)})`,
          { team: this.#teamName(teamId) },
        )
        this.#answeringAnswers[teamId] = answer
        this.onAnswerSubmitted?.(event.submission)
        break
      }
      case 'connectedCount':
        this.#setConnectedCount(event.count)
        break
      case 'failed':
        this.#startError = event.description
        this.#isRunning = false
        this.#log.change('BuzzerState.serverRunning', true, false)
        break
    }
    this.#emit()
  }

  // MARK: Helpers

  #setConnectedCount(count: number): void {
    this.#log.change('BuzzerState.joinedPhones', this.#connectedCount, count)
    this.#connectedCount = count
  }

  #setReconnecting(value: boolean): void {
    this.#log.change('BuzzerState.reconnecting', this.#isReconnecting, value)
    this.#isReconnecting = value
  }

  #setFirstBuzz(teamId: string | undefined): void {
    if (teamId === this.#firstBuzzTeamId) return
    this.#log.change(
      'BuzzerState.firstBuzz',
      this.#firstBuzzTeamId === undefined ? undefined : this.#teamName(this.#firstBuzzTeamId),
      teamId === undefined ? undefined : this.#teamName(teamId),
      teamId === undefined ? {} : { team: this.#teamName(teamId) },
    )
    this.#firstBuzzTeamId = teamId
  }

  #setClaimed(claimed: Set<string>): void {
    const old = this.#claimedTeamIds
    for (const id of claimed) {
      if (!old.has(id)) {
        this.#log.state(`Team claimed by a phone: ${this.#teamLabel(id)}`, {
          team: this.#teamName(id),
        })
      }
    }
    for (const id of old) {
      if (!claimed.has(id)) {
        this.#log.state(`Team lost its phone: ${this.#teamLabel(id)}`, {
          team: this.#teamName(id),
        })
      }
    }
    this.#claimedTeamIds = claimed
  }

  #teamName(teamId: string): string {
    return this.#latestTeams.find((team) => team.id === teamId)?.name ?? 'Unknown team'
  }

  #teamLabel(teamId: string): string {
    return `'${this.#teamName(teamId)}'`
  }

  #emit(): void {
    for (const listener of this.#listeners) listener()
  }
}

function sameRecord(
  a: Readonly<Record<string, number>> | undefined,
  b: Readonly<Record<string, number>> | undefined,
): boolean {
  if (a === undefined || b === undefined) return a === b
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key])
}
