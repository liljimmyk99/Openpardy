// One game's phones and buzzer rules, with no I/O (BuzzerCore `BuzzerRoom`). A transport hands
// it connections and decoded messages; the room answers through `BuzzerConnection` and reports
// to the host through `onEvent`.
//
// - Checks the Game PIN and protocol version on `join`, with rate limiting
// - Team claims, and giving a rejoining phone (same `device` id) its team back
// - Pings joined phones on the heartbeat; evicts phones that miss the TTL and sockets that
//   never join
// - Buzzes, the tie window, and the answering team's response countdown
// - Final wagers and answers
// - Logs `uiEvent`s and the phone's disconnect report from `join`
// - On stop, tells joined phones the session ended so they return to their Game PIN screen
// - Pauses the buzzers while a self-hosted server's host is away
//
// Swift's actor becomes a plain class: Node runs it on one thread and every method is
// synchronous, so nothing can interleave.

import type { LogLevel } from '../../logging/logEntry'
import type { Logger, LogMeta } from '../../logging/logger'
import { lengthOf } from '../../logging/verbose'
import type { Clock } from '../../util/clock'
import type { RandomInt } from '../../util/random'
import type { Cancellable, Scheduler } from '../../util/scheduler'
import { TeamClaimRegistry } from '../claimRegistry'
import {
  CLAIM_ATTEMPT_WINDOW_MS,
  CODE_ATTEMPT_WINDOW_MS,
  HEARTBEAT_TTL_MS,
  isSupportedVersion,
  JOIN_TTL_MS,
  MAX_CLAIM_ATTEMPTS,
  MAX_CODE_ATTEMPTS,
  MAX_UI_EVENTS,
  PING_INTERVAL_MS,
  PROTOCOL_VERSION,
  RATE_LIMIT_LOCKOUT_MS,
  TIE_WINDOW_MS,
  UI_EVENT_WINDOW_MS,
} from '../constants'
import { describeDisconnect, disconnectLogLevel, type DisconnectReason } from '../disconnectReason'
import { BuzzerEngine, type BuzzerMode } from '../engine'
import { FinalAnswerBook, type FinalAnswerWindow } from '../finalAnswerBook'
import { FinalWagerBook } from '../finalWagerBook'
import { formatDuration } from '../logDuration'
import {
  decodeClientMessage,
  phoneUIEventDescription,
  type BuzzerTeam,
  type ClientMessage,
  type ResponseTimerInfo,
  type ServerMessage,
} from '../messages'
import { summarizePhoneReport, type PhoneDisconnectReport } from '../phoneReport'
import { shortenUserAgent } from '../userAgent'
import type { BuzzerConnection } from './BuzzerConnection'
import type { BuzzerRoomEvent } from './BuzzerRoomEvent'
import { AttemptRateLimiter } from '../rateLimiter'

export interface BuzzerRoomDeps {
  /** The Game PIN phones must send in `join`. */
  readonly joinCode: string
  /** Lines go to the `buzzer` category. */
  readonly logger: Logger
  readonly clock: Clock
  readonly scheduler: Scheduler
  /** Picks among teams tied on score in the tie window. */
  readonly randomIndex: RandomInt
}

/** The room's view of one connection. */
class PhoneSession {
  /** The last pong (message or frame). */
  lastPong: number
  /** Whether the phone sent the right Game PIN. */
  isAuthenticated = false
  /** The page's `device` id from its `join`, if it sent a usable one. */
  deviceId: string | undefined
  /** The last team this phone held, kept after release so the disconnect line can name it. */
  claimedTeamName: string | undefined

  constructor(
    readonly connection: BuzzerConnection,
    /** When the WebSocket opened; sockets that never join are evicted from it. */
    readonly connectedAt: number,
  ) {
    this.lastPong = connectedAt
  }

  get id(): string {
    return this.connection.id
  }

  get remoteKey(): string {
    return this.connection.remoteKey
  }

  /** First four characters of `id`, to tell apart log lines from phones on one address. */
  get shortId(): string {
    return this.id.slice(0, 4).toLowerCase()
  }

  /** Its team once it has claimed one, otherwise its address, plus `shortId`. */
  get logLabel(): string {
    const where = `${this.remoteKey} #${this.shortId}`
    return this.claimedTeamName === undefined ? where : `${this.claimedTeamName} (${where})`
  }

  get meta(): LogMeta {
    return { team: this.claimedTeamName, remote: this.remoteKey }
  }
}

interface RunningResponseTimer {
  readonly teamId: string
  readonly endsAt: number
  readonly totalSeconds: number
}

export class BuzzerRoom {
  readonly joinCode: string
  readonly #log: Logger
  readonly #clock: Clock
  readonly #scheduler: Scheduler
  readonly #randomIndex: RandomInt
  readonly #listeners = new Set<(event: BuzzerRoomEvent) => void>()

  readonly #sessions = new Map<string, PhoneSession>()
  #heartbeat: Cancellable | undefined
  #isStopped = false
  /** A self-hosted server lost its host: phones show unavailable and buzzes are ignored. */
  #isHostAway = false
  /** Teams phones can pick from, as last pushed by the host, with `claimed` always false. */
  #currentTeams: BuzzerTeam[] = []
  #claims = new TeamClaimRegistry()
  #scores = new Map<string, number>()
  readonly #engine = new BuzzerEngine()
  readonly #wagerBook = new FinalWagerBook()
  readonly #answerBook = new FinalAnswerBook()
  #tieWindow: Cancellable | undefined
  /** Bumped whenever the tie window opens or is cancelled, so a stale timer does nothing. */
  #tieWindowGeneration = 0
  #responseTimer: RunningResponseTimer | undefined
  readonly #codeLimiter = new AttemptRateLimiter(
    MAX_CODE_ATTEMPTS,
    CODE_ATTEMPT_WINDOW_MS,
    RATE_LIMIT_LOCKOUT_MS,
  )
  readonly #claimLimiter = new AttemptRateLimiter(
    MAX_CLAIM_ATTEMPTS,
    CLAIM_ATTEMPT_WINDOW_MS,
    RATE_LIMIT_LOCKOUT_MS,
  )
  /** Keyed by session, so one chatty phone can't flood the log. */
  readonly #uiEventLimiter = new AttemptRateLimiter(
    MAX_UI_EVENTS,
    UI_EVENT_WINDOW_MS,
    UI_EVENT_WINDOW_MS,
  )

  constructor(deps: BuzzerRoomDeps) {
    this.joinCode = deps.joinCode
    this.#log = deps.logger
    this.#clock = deps.clock
    this.#scheduler = deps.scheduler
    this.#randomIndex = deps.randomIndex
  }

  /** Everything the host needs to know, in order. Nothing more arrives after `stop()`. */
  onEvent(listener: (event: BuzzerRoomEvent) => void): () => void {
    this.#listeners.add(listener)
    return () => {
      this.#listeners.delete(listener)
    }
  }

  #emit(event: BuzzerRoomEvent): void {
    if (this.#isStopped && event.kind !== 'failed') return
    for (const listener of [...this.#listeners]) listener(event)
  }

  // MARK: Lifecycle

  /** Starts the heartbeat. Call once the transport is accepting connections. */
  start(): void {
    if (this.#isStopped || this.#heartbeat !== undefined) return
    this.#scheduleHeartbeat()
  }

  /**
   * Ends the room: joined phones get `sessionEnded` first so they go back to the Game PIN
   * screen instead of retrying a PIN that no longer works. Returns how many connections closed.
   */
  stop(): number {
    this.#isStopped = true
    this.#heartbeat?.cancel()
    this.#heartbeat = undefined
    this.#cancelTieWindow()
    const closing = [...this.#sessions.values()]
    this.#sessions.clear()
    for (const session of closing) {
      this.#logDisconnect(session, { kind: 'serverStopped' })
      if (session.isAuthenticated) session.connection.send({ type: 'sessionEnded' }, true)
      else session.connection.close({ kind: 'serverStopped' })
    }
    this.#claims = new TeamClaimRegistry()
    this.#listeners.clear()
    return closing.length
  }

  get isStopped(): boolean {
    return this.#isStopped
  }

  /** The transport failed after it started. Tells the host. */
  reportFailure(description: string): void {
    for (const listener of [...this.#listeners]) listener({ kind: 'failed', description })
  }

  // MARK: Connections (transport → room)

  /** A phone opened a WebSocket. It has `JOIN_TTL_MS` to send a valid `join`. */
  connect(connection: BuzzerConnection): void {
    if (this.#isStopped) {
      connection.close({ kind: 'serverStopped' })
      return
    }
    const session = new PhoneSession(connection, this.#clock.now())
    this.#sessions.set(session.id, session)
    this.#publishCount()
    this.#log.info(
      `WebSocket connected: ${session.logLabel}, ${shortenUserAgent(connection.userAgent)} (open connections: ${this.#sessions.size})`,
      { remote: session.remoteKey },
    )
  }

  /** The connection ended on the transport's side. Frees its team and logs why. */
  disconnect(connectionId: string, reason: DisconnectReason): void {
    const session = this.#sessions.get(connectionId)
    if (session) this.#removeSession(session, reason)
  }

  /** Whether the room still has the connection. Once it doesn't, the transport can stop reading. */
  isConnected(connectionId: string): boolean {
    return this.#sessions.has(connectionId)
  }

  /** A WebSocket-level pong frame arrived; it counts like a `pong` message. */
  receivedPong(connectionId: string): void {
    const session = this.#sessions.get(connectionId)
    if (session) session.lastPong = this.#clock.now()
  }

  /** One text message from a phone, as JSON. */
  receiveText(text: string, connectionId: string): void {
    const session = this.#sessions.get(connectionId)
    if (!session) return
    let message: ClientMessage
    try {
      message = decodeClientMessage(text)
    } catch {
      this.#log.warning(`Ignored an undecodable message from ${session.logLabel}`, session.meta)
      return
    }
    this.#handleClientMessage(message, session)
  }

  /** One decoded message from a phone. */
  receive(message: ClientMessage, connectionId: string): void {
    const session = this.#sessions.get(connectionId)
    if (session) this.#handleClientMessage(message, session)
  }

  // MARK: Broadcasting

  /** Sends a message to every joined phone. */
  broadcast(message: ServerMessage): void {
    for (const session of this.#sessions.values()) {
      if (session.isAuthenticated) session.connection.send(message)
    }
  }

  // MARK: Teams and claims

  /**
   * Replaces the team list phones pick from. Claims on teams that no longer exist are dropped.
   * Does nothing if the visible fields did not change.
   */
  updateTeams(teams: readonly BuzzerTeam[]): void {
    const normalized = teams.map((team) => ({
      id: team.id,
      name: team.name,
      color: team.color,
      claimed: false,
    }))
    if (sameTeams(normalized, this.#currentTeams)) return
    this.#currentTeams = normalized
    this.#claims.prune(new Set(normalized.map((team) => team.id)))
    // Renamed teams: later log lines use the new name.
    for (const team of normalized) {
      const sessionId = this.#claims.sessionId(team.id)
      const session = sessionId === undefined ? undefined : this.#sessions.get(sessionId)
      if (session) session.claimedTeamName = team.name
    }
    this.#claimsChanged()
  }

  /**
   * Frees a team's slot and disconnects its phone, which shows "Removed by host". The team and
   * its score are untouched, so a new phone can claim it.
   */
  removePhone(teamId: string): void {
    const sessionId = this.#claims.remove(teamId)
    if (sessionId === undefined) return
    const session = this.#sessions.get(sessionId)
    if (session) {
      session.connection.send({ type: 'removed' }, true)
      this.#removeSession(session, { kind: 'removedByHost' })
    }
    this.#claimsChanged()
  }

  // MARK: Host presence

  /**
   * The host's connection dropped (true) or came back (false). Only a self-hosted server calls
   * this. While away, every phone shows the buzzer as unavailable and buzzes are ignored.
   */
  setHostAway(away: boolean): void {
    if (away === this.#isHostAway) return
    this.#isHostAway = away
    this.#log.state(`Host ${away ? 'away: buzzers paused' : 'back: buzzers resumed'}`)
    for (const teamId of this.#claims.claimedTeamIds) this.#sendBuzzerState(teamId)
  }

  // MARK: Buzzer

  /** Latest scores, used to break ties between simultaneous buzzes. */
  updateScores(scores: Readonly<Record<string, number>>): void {
    this.#scores = new Map(Object.entries(scores))
  }

  /** Sets up the buzzers for a new screen: clears lockouts and any buzz in progress. */
  setBuzzerMode(mode: BuzzerMode): void {
    this.#cancelTieWindow()
    this.#engine.apply(mode)
    this.#buzzerChanged()
  }

  /** The team answered wrong: lock it out and re-arm the others. */
  markWrong(teamId: string): void {
    this.#engine.markWrong(teamId, this.#claims.claimedTeamIds)
    this.#buzzerChanged()
  }

  markCorrect(): void {
    this.#cancelTieWindow()
    this.#engine.markCorrect()
    this.#buzzerChanged()
  }

  #handleBuzz(session: PhoneSession): void {
    if (this.#isHostAway) return
    const teamId = this.#claims.teamId(session.id)
    if (teamId === undefined) return
    const outcome = this.#engine.buzz({
      teamId,
      receivedAt: this.#clock.now(),
      score: this.#scores.get(teamId) ?? 0,
    })
    switch (outcome) {
      case 'tooEarly':
        session.connection.send({ type: 'buzzerState', state: 'tooEarly' })
        break
      case 'ignored':
        break
      case 'windowStarted':
        this.#openTieWindow()
        this.#buzzerChanged()
        break
      case 'addedToWindow':
        this.#buzzerChanged()
        break
    }
  }

  #openTieWindow(): void {
    this.#tieWindow?.cancel()
    const generation = ++this.#tieWindowGeneration
    this.#tieWindow = this.#scheduler.schedule(TIE_WINDOW_MS, () => {
      this.#closeTieWindow(generation)
    })
  }

  #cancelTieWindow(): void {
    this.#tieWindow?.cancel()
    this.#tieWindow = undefined
    this.#tieWindowGeneration++
  }

  #closeTieWindow(generation: number): void {
    if (generation !== this.#tieWindowGeneration || this.#isStopped) return
    this.#tieWindow = undefined
    const contenders = this.#engine.window.map((buzz) => `'${this.#teamName(buzz.teamId)}'`)
    const winner = this.#engine.closeWindow(this.#randomIndex)
    if (winner) {
      const name = this.#teamName(winner.teamId)
      const how = contenders.length > 1 ? `tie between ${contenders.join(', ')} broken` : 'no tie'
      this.#log.state(
        `Tie window closed: ${contenders.length} buzz(es), winner '${name}' (${how})`,
        { team: name },
      )
      this.#log.info(`${name} buzzed in first`, { team: name })
    }
    this.#buzzerChanged()
  }

  /** Pushes each claimed phone its button state and tells the host who is answering. */
  #buzzerChanged(): void {
    for (const teamId of this.#claims.claimedTeamIds) this.#sendBuzzerState(teamId)
    this.#emit({ kind: 'firstBuzz', teamId: this.#engine.firstBuzzTeamId })
  }

  #sendBuzzerState(teamId: string): void {
    const state = this.#isHostAway ? 'unavailable' : this.#engine.phoneState(teamId)
    this.#sendToTeam({ type: 'buzzerState', state }, teamId)
  }

  // MARK: Response timer

  /**
   * Starts the answering team's response countdown on every phone, or stops it when `teamId`
   * is undefined. Phones count down themselves from the start message.
   */
  setResponseTimer(teamId: string | undefined, seconds: number): void {
    if (teamId !== undefined) {
      this.#responseTimer = {
        teamId,
        endsAt: this.#clock.now() + seconds * 1000,
        totalSeconds: seconds,
      }
      const info = this.#responseTimerInfo()
      if (info) this.broadcast({ type: 'responseTimer', info })
    } else {
      if (this.#responseTimer === undefined) return
      this.#responseTimer = undefined
      this.broadcast({ type: 'responseTimerStopped' })
    }
  }

  /** The running countdown with the time left now, for a phone that claims mid-response. */
  #responseTimerInfo(): ResponseTimerInfo | undefined {
    const timer = this.#responseTimer
    if (!timer) return undefined
    return {
      teamId: timer.teamId,
      remaining: Math.max(0, (timer.endsAt - this.#clock.now()) / 1000),
      total: timer.totalSeconds,
    }
  }

  // MARK: Final wagers

  /**
   * Opens wagering and tells every claimed phone what it can wager. `limits` maps each team to
   * its max wager; teams at zero or below are excluded.
   */
  openWagering(
    limits: Readonly<Record<string, number>>,
    wagers: Readonly<Record<string, number>>,
  ): void {
    this.#wagerBook.open(limits, wagers)
    for (const teamId of this.#claims.claimedTeamIds) this.#sendWagerInfo(teamId)
  }

  closeWagering(): void {
    if (!this.#wagerBook.isOpen) return
    this.#wagerBook.close()
    for (const teamId of this.#claims.claimedTeamIds) {
      this.#sendToTeam({ type: 'wagerClosed' }, teamId)
    }
  }

  /** The host entered, edited (`amount`) or cleared (undefined) a wager. */
  setWager(teamId: string, amount: number | undefined): void {
    if (amount !== undefined) {
      const stored = this.#wagerBook.hostSet(teamId, amount)
      if (stored === undefined) return
      this.#sendToTeam({ type: 'wagerLocked', wager: stored }, teamId)
    } else {
      this.#wagerBook.hostClear(teamId)
      this.#sendWagerInfo(teamId)
    }
  }

  #sendWagerInfo(teamId: string): void {
    const info = this.#wagerBook.info(teamId)
    if (info) this.#sendToTeam({ type: 'wagerInfo', info }, teamId)
  }

  #handleSubmitWager(amount: number, session: PhoneSession): void {
    const teamId = this.#claims.teamId(session.id)
    if (teamId === undefined) return
    const result = this.#wagerBook.submit(teamId, amount)
    if (result.kind === 'accepted') {
      session.connection.send({ type: 'wagerLocked', wager: result.amount })
      this.#emit({ kind: 'wager', submission: { teamId, amount: result.amount } })
      const name = this.#teamName(teamId)
      this.#log.info(`${name} submitted a Final wager`, { team: name })
    } else {
      session.connection.send({ type: 'wagerRejected', reason: result.reason })
    }
  }

  // MARK: Final answers

  /**
   * Opens, locks or closes Final answering and updates every claimed phone. `answers` are the
   * ones stored in the game, so a restarted server or a rejoining phone shows what the team sent.
   */
  setAnswering(window: FinalAnswerWindow, answers: Readonly<Record<string, string>>): void {
    const wasOpen = this.#answerBook.window !== 'closed'
    this.#answerBook.set(window, answers)
    for (const teamId of this.#claims.claimedTeamIds) {
      if (window === 'closed') {
        if (wasOpen) this.#sendToTeam({ type: 'answerClosed' }, teamId)
      } else {
        this.#sendAnswerInfo(teamId)
      }
    }
  }

  #sendAnswerInfo(teamId: string): void {
    const info = this.#answerBook.info(teamId)
    if (info) this.#sendToTeam({ type: 'answerInfo', info }, teamId)
  }

  #handleSubmitAnswer(answer: string, session: PhoneSession): void {
    const teamId = this.#claims.teamId(session.id)
    if (teamId === undefined) return
    const result = this.#answerBook.submit(teamId, answer)
    if (result.kind === 'accepted') {
      session.connection.send({ type: 'answerSaved', answer: result.answer })
      this.#emit({ kind: 'answer', submission: { teamId, answer: result.answer } })
      const name = this.#teamName(teamId)
      this.#log.info(`${name} saved a Final answer`, { team: name })
    } else {
      session.connection.send({ type: 'answerRejected', reason: result.reason })
    }
  }

  // MARK: Phone messages

  #handleClientMessage(message: ClientMessage, session: PhoneSession): void {
    this.#logInbound(message, session)
    switch (message.type) {
      case 'join':
        this.#handleJoin(message, session)
        break
      case 'claim': {
        if (!session.isAuthenticated) return
        if (this.#claimLimiter.record(session.remoteKey, this.#clock.now())) {
          session.connection.send({ type: 'claimRejected', reason: 'rateLimited' })
          const name = this.#teamName(message.teamId)
          this.#log.warning(`Claim of ${name} by ${session.logLabel} rejected: rate limited`, {
            team: name,
            remote: session.remoteKey,
          })
          return
        }
        this.#claimTeam(message.teamId, session, false)
        break
      }
      case 'pong':
        session.lastPong = this.#clock.now()
        break
      case 'buzz':
        if (session.isAuthenticated) this.#handleBuzz(session)
        break
      case 'submitWager':
        if (session.isAuthenticated) this.#handleSubmitWager(message.amount, session)
        break
      case 'submitAnswer':
        if (session.isAuthenticated) this.#handleSubmitAnswer(message.answer, session)
        break
      case 'uiEvent':
        this.#handleUIEvent(message.event, message.at, session)
        break
    }
  }

  #handleJoin(
    join: { readonly code: string; readonly version: number } & {
      readonly diag?: PhoneDisconnectReport
      readonly device?: string
    },
    session: PhoneSession,
  ): void {
    const remote = { remote: session.remoteKey }
    if (!isSupportedVersion(join.version)) {
      session.connection.send({ type: 'joinRejected', reason: 'unsupportedVersion' }, true)
      this.#log.warning(
        `Join from ${session.logLabel} rejected: page speaks protocol v${join.version}, this Mac v${PROTOCOL_VERSION} (an old page left open; reload it)`,
        remote,
      )
      this.#removeSession(session, { kind: 'joinRejected', reason: 'unsupportedVersion' })
      return
    }
    // A blocked address is refused even with the right code, otherwise the lockout would only
    // slow down guessing, not stop it.
    if (this.#codeLimiter.isBlocked(session.remoteKey, this.#clock.now())) {
      session.connection.send({ type: 'joinRejected', reason: 'rateLimited' }, true)
      this.#log.warning(
        `Join from ${session.logLabel} rejected: too many wrong Game PINs from this address`,
        remote,
      )
      this.#removeSession(session, { kind: 'joinRejected', reason: 'rateLimited' })
      return
    }
    if (join.code !== this.joinCode) {
      const limited = this.#codeLimiter.record(session.remoteKey, this.#clock.now())
      const reason = limited ? 'rateLimited' : 'invalidCode'
      session.connection.send({ type: 'joinRejected', reason }, true)
      // The wrong code is logged (cut short) to tell typos from an old game's PIN; the right
      // PIN never reaches this line.
      this.#log.warning(
        `Join from ${session.logLabel} rejected: wrong Game PIN '${join.code.slice(0, 16)}'${limited ? ' (now rate limited)' : ''}`,
        remote,
      )
      this.#removeSession(session, { kind: 'joinRejected', reason })
      return
    }
    session.isAuthenticated = true
    session.deviceId = join.device
    session.lastPong = this.#clock.now()
    session.connection.send({ type: 'joinAccepted', teams: this.#teamsPayload() })
    this.#publishCount()
    this.#log.info(`Join accepted from ${session.logLabel}`, remote)
    if (join.diag) {
      this.#log.notice(
        `Phone report (${session.remoteKey} #${session.shortId}): ${summarizePhoneReport(join.diag)}`,
        remote,
      )
    }
    // A phone coming back (background, lock screen, Wi-Fi blip) goes straight back to its team.
    if (join.device !== undefined) {
      const teamId = this.#claims.teamToRestore(join.device, this.#validTeamIds())
      if (teamId !== undefined) this.#claimTeam(teamId, session, true)
    }
  }

  /** `phone:` line for every inbound message but pongs. Never the PIN or a Final answer's text. */
  #logInbound(message: ClientMessage, session: PhoneSession): void {
    let what: string
    switch (message.type) {
      case 'join':
        what = `join v${message.version}${message.device === undefined ? '' : ' with device id'}${message.diag === undefined ? '' : ' with disconnect report'}`
        break
      case 'claim':
        what = `claim '${this.#teamName(message.teamId)}'`
        break
      case 'pong':
      case 'uiEvent':
        return
      case 'buzz':
        what = 'buzz'
        break
      case 'submitWager':
        what = `submitWager $${message.amount}`
        break
      case 'submitAnswer':
        what = `submitAnswer (${lengthOf(message.answer)})`
        break
    }
    this.#log.phone(`${session.logLabel}: ${what}`, session.meta)
  }

  /** Logs a page-only event. Unknown events and phones over the limit are dropped silently. */
  #handleUIEvent(event: string, at: number | undefined, session: PhoneSession): void {
    if (!session.isAuthenticated) return
    if (this.#uiEventLimiter.record(session.id, this.#clock.now())) return
    const description = phoneUIEventDescription(event)
    if (description === undefined) return
    // Events from while the phone was offline arrive late; the page's own time shows when.
    const when = at === undefined ? '' : ` (phone time ${isoTime(at)})`
    this.#log.phone(`${session.logLabel}: ${description}${when}`, session.meta)
  }

  // MARK: Claims

  /**
   * Gives `teamId` to `session`. `restoring` is a rejoining phone getting its last team back
   * unasked, so a refusal is silent: it just picks again.
   */
  #claimTeam(teamId: string, session: PhoneSession, restoring: boolean): void {
    const previousTeamId = this.#claims.teamId(session.id)
    const result = this.#claims.claim(teamId, session.id, session.deviceId, this.#validTeamIds())
    switch (result.kind) {
      case 'claimed':
      case 'reclaimed': {
        if (result.kind === 'reclaimed') {
          const old = this.#sessions.get(result.fromSessionId)
          if (old) {
            // Same phone, older connection the TTL hasn't caught yet.
            old.connection.close({ kind: 'replacedByNewConnection' })
            this.#removeSession(old, { kind: 'replacedByNewConnection' })
          }
        }
        this.#sendClaimState(teamId, session)
        this.#claimsChanged()
        if (previousTeamId !== undefined && previousTeamId !== teamId) {
          const previous = this.#teamName(previousTeamId)
          this.#log.info(`${previous} released by ${session.logLabel}`, {
            team: previous,
            remote: session.remoteKey,
          })
        }
        session.claimedTeamName = this.#teamName(teamId)
        const how = restoring ? 'Team restored on rejoin' : 'Claim accepted'
        this.#log.info(`${how}: ${session.logLabel}`, session.meta)
        break
      }
      case 'alreadyHeld':
        this.#sendClaimState(teamId, session)
        break
      case 'taken':
      case 'invalidTeam': {
        if (restoring) return
        // Refresh the picker first so the rejection message isn't wiped by it.
        session.connection.send({ type: 'teams', teams: this.#teamsPayload() })
        if (result.kind === 'taken') {
          session.connection.send({ type: 'claimRejected', reason: 'taken' })
          const name = this.#teamName(teamId)
          this.#log.info(
            `Claim of ${name} by ${session.logLabel} rejected: another phone holds it`,
            { team: name, remote: session.remoteKey },
          )
        } else {
          session.connection.send({ type: 'claimRejected', reason: 'invalidTeam' })
          this.#log.info(`Claim by ${session.logLabel} rejected: no such team`, {
            remote: session.remoteKey,
          })
        }
        break
      }
    }
  }

  /** Everything a phone needs after taking its team: claim, buzzer, open Final screen, countdown. */
  #sendClaimState(teamId: string, session: PhoneSession): void {
    session.connection.send({ type: 'claimAccepted', teamId })
    this.#sendBuzzerState(teamId)
    this.#sendWagerInfo(teamId)
    this.#sendAnswerInfo(teamId)
    const info = this.#responseTimerInfo()
    if (info) session.connection.send({ type: 'responseTimer', info })
  }

  /** Teams with their current claim flags. */
  #teamsPayload(): BuzzerTeam[] {
    return this.#currentTeams.map((team) => ({
      ...team,
      claimed: this.#claims.isClaimed(team.id),
    }))
  }

  #validTeamIds(): Set<string> {
    return new Set(this.#currentTeams.map((team) => team.id))
  }

  /** Tells every phone and the host that claims or teams changed. */
  #claimsChanged(): void {
    this.broadcast({ type: 'teams', teams: this.#teamsPayload() })
    this.#emit({ kind: 'claimedTeams', teamIds: this.#claims.claimedTeamIds })
  }

  #sendToTeam(message: ServerMessage, teamId: string): void {
    const sessionId = this.#claims.sessionId(teamId)
    const session = sessionId === undefined ? undefined : this.#sessions.get(sessionId)
    session?.connection.send(message)
  }

  /** A team's name for log lines. */
  #teamName(teamId: string): string {
    return this.#currentTeams.find((team) => team.id === teamId)?.name ?? 'Unknown team'
  }

  // MARK: Sessions

  /**
   * Drops a session, frees the team it held, and logs why. Doesn't close the connection, so a
   * message sent with `closeAfterSending` still goes out.
   */
  #removeSession(session: PhoneSession, reason: DisconnectReason): void {
    if (!this.#sessions.delete(session.id)) return
    this.#publishCount()
    const teamId = this.#claims.release(session.id)
    if (teamId !== undefined) {
      const name = this.#teamName(teamId)
      this.#log.debug(`${name} released by ${session.remoteKey} #${session.shortId}`, {
        team: name,
        remote: session.remoteKey,
      })
      this.#claimsChanged()
    }
    this.#logDisconnect(session, reason)
  }

  /** One line per disconnect: who, for how long, and why. */
  #logDisconnect(session: PhoneSession, reason: DisconnectReason): void {
    const duration = formatDuration(this.#clock.now() - session.connectedAt)
    const joined = this.#joinedCount()
    const state = session.isAuthenticated ? 'connected' : 'connected, not joined,'
    logAt(
      this.#log,
      disconnectLogLevel(reason),
      `Disconnected ${session.logLabel} (${state} ${duration}): ${describeDisconnect(reason)}. Phones still joined: ${joined}`,
      session.meta,
    )
  }

  #joinedCount(): number {
    let count = 0
    for (const session of this.#sessions.values()) if (session.isAuthenticated) count++
    return count
  }

  #publishCount(): void {
    this.#emit({ kind: 'connectedCount', count: this.#joinedCount() })
  }

  // MARK: Heartbeat

  #scheduleHeartbeat(): void {
    this.#heartbeat = this.#scheduler.schedule(PING_INTERVAL_MS, () => {
      if (this.#isStopped) return
      this.#heartbeatTick()
      this.#scheduleHeartbeat()
    })
  }

  #heartbeatTick(): void {
    const now = this.#clock.now()
    const toRemove: [PhoneSession, DisconnectReason][] = []
    for (const session of this.#sessions.values()) {
      if (!session.isAuthenticated) {
        // Never joined: give it `JOIN_TTL_MS` to send a valid `join`, don't ping it.
        const waited = now - session.connectedAt
        if (waited > JOIN_TTL_MS) {
          const reason: DisconnectReason = { kind: 'neverJoined', afterMs: waited }
          session.connection.close(reason)
          toRemove.push([session, reason])
        }
      } else if (now - session.lastPong > HEARTBEAT_TTL_MS) {
        const reason: DisconnectReason = {
          kind: 'heartbeatTimeout',
          sinceLastPongMs: now - session.lastPong,
        }
        session.connection.close(reason)
        toRemove.push([session, reason])
      } else {
        session.connection.send({ type: 'ping' })
      }
    }
    // Removing a session also frees the team it held.
    for (const [session, reason] of toRemove) this.#removeSession(session, reason)
    this.#codeLimiter.prune(now)
    this.#claimLimiter.prune(now)
    this.#uiEventLimiter.prune(now)
  }
}

function sameTeams(a: readonly BuzzerTeam[], b: readonly BuzzerTeam[]): boolean {
  return (
    a.length === b.length &&
    a.every((team, index) => {
      const other = b[index]
      return (
        other !== undefined &&
        team.id === other.id &&
        team.name === other.name &&
        team.color === other.color
      )
    })
  )
}

function logAt(logger: Logger, level: LogLevel, message: string, meta: LogMeta): void {
  logger[level](message, meta)
}

/** ISO 8601 with milliseconds, in UTC, like Swift's `.iso8601` with fractional seconds. */
function isoTime(epochMs: number): string {
  const date = new Date(epochMs)
  return Number.isNaN(date.getTime()) ? String(epochMs) : date.toISOString()
}
