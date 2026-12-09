// The self-hosted buzzer server as seen by `BuzzerState` (Macpardy `RemoteBuzzerBackend`). The
// app opens a WebSocket to `wss://<server>/host`, authenticates with the host token (`hello`)
// and gets the Game PIN back. Game changes go out as host commands; the server's events come
// back as `BuzzerRoomEvent`s.
//
// If the connection drops, the backend reconnects with backoff for as long as the server keeps
// the room (its grace period), taking the room back with the resume token. It then reports
// `connected` and `BuzzerState` resyncs the game. When the grace period runs out the room is
// reported as ended.
//
// The host token only travels over `wss://` (loopback may use `ws://`, to try a server on this
// computer) and is never logged; neither is the resume token.

import type { BuzzerMode } from '../../core/buzzer/engine'
import type { FinalAnswerWindow } from '../../core/buzzer/finalAnswerBook'
import type { BuzzerTeam } from '../../core/buzzer/messages'
import type { BuzzerRoomEvent } from '../../core/buzzer/room/BuzzerRoomEvent'
import {
  describeHostCommand,
  encodeHostCommand,
  makeHello,
  type HostCommand,
} from '../../core/buzzerHost/commands'
import {
  GRACE_PERIOD_MAX_MS,
  GRACE_PERIOD_MIN_MS,
  HELLO_TIMEOUT_MS,
  HOST_PATH,
  HOST_PING_INTERVAL_MS,
  HOST_TTL_MS,
  isSupportedHostVersion,
} from '../../core/buzzerHost/constants'
import {
  decodeHostEvent,
  describeHostEvent,
  isFatalHostError,
  roomEventFromHostEvent,
  type HostErrorCode,
  type RoomOpened,
} from '../../core/buzzerHost/events'
import type { ExternalServerAddress } from '../../core/settings/appSettings'
import type { Clock } from '../../core/util/clock'
import type { Cancellable, Scheduler } from '../../core/util/scheduler'
import { AppLogger } from '../logging/AppLogger'
import type { HostTokenStore } from '../persistence/HostTokenStore'
import {
  BuzzerBackendError,
  type BuzzerBackend,
  type BuzzerBackendSession,
  type BuzzerConnectionStatus,
} from './BuzzerBackend'
import type { HostSocket, HostSocketFactory } from './HostSocket'

/** First wait between reconnect attempts, doubled up to `MAX_BACKOFF_MS`. */
export const INITIAL_BACKOFF_MS = 1_000
export const MAX_BACKOFF_MS = 5_000

export interface RemoteBackendDeps {
  /** The server address from Settings, read at every start. */
  readonly address: () => ExternalServerAddress | undefined
  readonly tokenStore: Pick<HostTokenStore, 'token'>
  readonly socketFactory: HostSocketFactory
  readonly clock: Clock
  /** For the hello timeout and the watchdog. */
  readonly scheduler: Scheduler
  /** Waits between reconnect attempts; tests pass one that only moves a fake clock. */
  readonly sleep?: (ms: number) => Promise<void>
  /** `Openpardy/<version>`, for the server's log. */
  readonly clientName: string
}

/** `https://host/base` → `wss://host/base/host` (`http` → `ws` on loopback). */
export function hostUrlFor(baseUrl: string): string {
  const secure = !baseUrl.startsWith('http://')
  return `${secure ? 'wss' : 'ws'}://${baseUrl.replace(/^[a-z]+:\/\//i, '')}${HOST_PATH}`
}

/** The link phones open: the entered address with `?code=`. */
export function remoteJoinUrl(baseUrl: string, code: string): string {
  return `${baseUrl}?code=${code}`
}

/** The server's grace period in ms, kept to the protocol's range. */
export function clampedGraceMs(seconds: number): number {
  return Math.min(Math.max(seconds * 1000, GRACE_PERIOD_MIN_MS), GRACE_PERIOD_MAX_MS)
}

function errorFor(code: HostErrorCode): BuzzerBackendError {
  switch (code) {
    case 'badToken':
      return BuzzerBackendError.badToken()
    case 'rateLimited':
      return BuzzerBackendError.rateLimited()
    case 'unsupportedVersion':
      return BuzzerBackendError.unsupportedVersion()
    case 'serverFull':
      return BuzzerBackendError.serverFull()
    case 'roomNotFound':
      return BuzzerBackendError.roomNotFound()
    case 'helloRequired':
    case 'badMessage':
      return BuzzerBackendError.unreachable('unexpected reply from the server')
  }
}

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

interface Opened {
  readonly opened: RoomOpened
  readonly socket: HostSocket
  /** Messages that arrived right after `roomOpened`, before the run handlers took over. */
  readonly pending: readonly string[]
}

export class RemoteBackend implements BuzzerBackend {
  onStatusChange: ((status: BuzzerConnectionStatus) => void) | undefined

  readonly #sleep: (ms: number) => Promise<void>
  readonly #listeners = new Set<(event: BuzzerRoomEvent) => void>()
  /** Bumped by `stop()` and when the room ends, so late callbacks from older work do nothing. */
  #generation = 0
  #socket: HostSocket | undefined
  #isConnected = false
  #hostUrl = ''
  #token = ''
  #resumeToken: string | undefined
  #graceMs = GRACE_PERIOD_MIN_MS
  #lastReceived = 0
  #watchdog: Cancellable | undefined

  constructor(private readonly deps: RemoteBackendDeps) {
    this.#sleep =
      deps.sleep ??
      ((ms) =>
        new Promise((resolve) => {
          deps.scheduler.schedule(ms, resolve)
        }))
  }

  // MARK: Lifecycle

  async start(): Promise<BuzzerBackendSession> {
    await this.stop()
    const address = this.deps.address()
    const token = this.deps.tokenStore.token()
    if (address === undefined || token === undefined || token === '') {
      AppLogger.buzzer.error(
        "External buzzer server not started: the server address or host token isn't set",
      )
      throw BuzzerBackendError.notConfigured()
    }
    const generation = this.#generation
    this.#hostUrl = hostUrlFor(address.url)
    this.#token = token
    this.#resumeToken = undefined

    AppLogger.buzzer.info(`Connecting to the external buzzer server at ${address.host}`)
    const { opened, socket, pending } = await this.#open(undefined)
    if (generation !== this.#generation) {
      socket.close()
      throw BuzzerBackendError.unreachable('stopped while connecting')
    }
    this.#resumeToken = opened.resumeToken
    this.#graceMs = clampedGraceMs(opened.gracePeriod)
    AppLogger.buzzer.info(
      `External buzzer room open (grace period ${Math.round(this.#graceMs / 1000)}s)`,
    )
    this.#attach(socket, generation, pending)
    this.#startWatchdog(generation)

    const listeners = this.#listeners
    return {
      joinCode: opened.code,
      baseUrl: address.url,
      joinUrl: remoteJoinUrl(address.url, opened.code),
      onEvent(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    }
  }

  async stop(): Promise<void> {
    this.#generation += 1
    this.#watchdog?.cancel()
    this.#watchdog = undefined
    const socket = this.#socket
    if (this.#isConnected && socket !== undefined) {
      try {
        await socket.send(encodeHostCommand({ type: 'closeRoom' }))
      } catch {
        // Already gone; the server ends the room after its grace period.
      }
    }
    socket?.close()
    this.#socket = undefined
    this.#isConnected = false
    this.#listeners.clear()
    this.#resumeToken = undefined
    this.#token = ''
  }

  // MARK: Game → phones

  updateTeams(teams: readonly BuzzerTeam[]): void {
    this.#send({ type: 'updateTeams', teams })
  }
  updateScores(scores: Readonly<Record<string, number>>): void {
    this.#send({ type: 'updateScores', scores })
  }
  setBuzzerMode(mode: BuzzerMode): void {
    this.#send({ type: 'setBuzzerMode', mode })
  }
  markWrong(teamId: string): void {
    this.#send({ type: 'markWrong', teamId })
  }
  markCorrect(): void {
    this.#send({ type: 'markCorrect' })
  }
  setResponseTimer(teamId: string | undefined, seconds: number): void {
    this.#send({ type: 'setResponseTimer', teamId, seconds })
  }
  openWagering(
    limits: Readonly<Record<string, number>>,
    wagers: Readonly<Record<string, number>>,
  ): void {
    this.#send({ type: 'openWagering', limits, wagers })
  }
  closeWagering(): void {
    this.#send({ type: 'closeWagering' })
  }
  setWager(teamId: string, amount: number | undefined): void {
    this.#send({ type: 'setWager', teamId, amount })
  }
  setAnswering(window: FinalAnswerWindow, answers: Readonly<Record<string, string>>): void {
    this.#send({ type: 'setAnswering', window, answers })
  }
  removePhone(teamId: string): void {
    this.#send({ type: 'removePhone', teamId })
  }
  broadcastPhase(phase: string): void {
    this.#send({ type: 'broadcastPhase', phase })
  }

  /** Commands sent while the connection is down are dropped; `BuzzerState` resyncs after. */
  #send(command: HostCommand): void {
    const socket = this.#socket
    if (!this.#isConnected || socket === undefined) return
    socket.send(encodeHostCommand(command)).catch((error: unknown) => {
      AppLogger.buzzer.debug(
        `Host command '${describeHostCommand(command)}' not sent: ${errorText(error)}`,
      )
    })
  }

  // MARK: Connecting

  /** Opens a socket, sends `hello` and waits for the room. Rejects with a `BuzzerBackendError`. */
  #open(resumeToken: string | undefined): Promise<Opened> {
    const socket = this.deps.socketFactory(this.#hostUrl)
    const hello = encodeHostCommand(
      makeHello(this.#token, { resumeToken, client: this.deps.clientName }),
    )
    return new Promise((resolve, reject) => {
      let settled = false
      const pending: string[] = []
      const fail = (error: BuzzerBackendError) => {
        if (settled) return
        settled = true
        timeout.cancel()
        socket.onMessage = undefined
        socket.onClose = undefined
        socket.close()
        reject(error)
      }
      const timeout = this.deps.scheduler.schedule(HELLO_TIMEOUT_MS, () => {
        fail(BuzzerBackendError.unreachable('no answer from the server'))
      })
      socket.onClose = (reason) => {
        fail(BuzzerBackendError.unreachable(reason))
      }
      socket.onMessage = (text) => {
        if (settled) {
          pending.push(text)
          return
        }
        const event = decodeHostEvent(text)
        if (event === undefined) return
        switch (event.type) {
          case 'roomOpened':
            if (!isSupportedHostVersion(event.opened.hostProtocolVersion)) {
              fail(BuzzerBackendError.unsupportedVersion())
              return
            }
            settled = true
            timeout.cancel()
            resolve({ opened: event.opened, socket, pending })
            return
          case 'error':
            if (isFatalHostError(event.error.code)) fail(errorFor(event.error.code))
            return
          case 'ping':
            socket.send(encodeHostCommand({ type: 'pong' })).catch(() => undefined)
            return
          default:
            return
        }
      }
      socket
        .connect()
        .then(() => socket.send(hello))
        .catch((error: unknown) => {
          fail(BuzzerBackendError.unreachable(errorText(error)))
        })
    })
  }

  /** Makes `socket` the live connection and replays what arrived while it was being set up. */
  #attach(socket: HostSocket, generation: number, pending: readonly string[]): void {
    this.#socket = socket
    this.#isConnected = true
    this.#lastReceived = this.deps.clock.now()
    socket.onMessage = (text) => {
      this.#receive(text, socket, generation)
    }
    socket.onClose = (reason) => {
      if (generation !== this.#generation || socket !== this.#socket) return
      AppLogger.buzzer.warning(`Lost the connection to the external buzzer server: ${reason}`)
      void this.#reconnect(generation)
    }
    for (const text of pending) this.#receive(text, socket, generation)
  }

  // MARK: Receiving and reconnecting

  #receive(text: string, socket: HostSocket, generation: number): void {
    if (generation !== this.#generation || socket !== this.#socket) return
    this.#lastReceived = this.deps.clock.now()
    const event = decodeHostEvent(text)
    if (event === undefined) {
      AppLogger.buzzer.debug('Ignored an unreadable message from the buzzer server')
      return
    }
    // The heartbeat would be a line every 5 s; everything else is logged.
    if (event.type !== 'ping') {
      AppLogger.buzzer.debug(`Buzzer server → host: ${describeHostEvent(event)}`)
    }
    switch (event.type) {
      case 'ping':
        socket.send(encodeHostCommand({ type: 'pong' })).catch(() => undefined)
        return
      case 'roomClosed':
        this.#finish(`server closed the room (${event.reason.slice(0, 64)})`)
        return
      case 'error':
        if (isFatalHostError(event.error.code)) this.#finish(`server error ${event.error.code}`)
        return
      default: {
        const roomEvent = roomEventFromHostEvent(event)
        if (roomEvent !== undefined) {
          for (const listener of [...this.#listeners]) listener(roomEvent)
        }
      }
    }
  }

  /**
   * Retries with backoff until the room is taken back, or ends the room when the grace period
   * is over or the server refuses.
   */
  async #reconnect(generation: number): Promise<void> {
    this.#isConnected = false
    this.#socket?.close()
    this.#socket = undefined
    this.onStatusChange?.({ kind: 'reconnecting' })

    const deadline = this.deps.clock.now() + this.#graceMs
    let delay = INITIAL_BACKOFF_MS
    let attempt = 0
    while (generation === this.#generation) {
      await this.#sleep(delay)
      if (generation !== this.#generation) return
      if (this.deps.clock.now() >= deadline) break
      attempt += 1
      try {
        const { opened, socket, pending } = await this.#open(this.#resumeToken)
        if (generation !== this.#generation) {
          socket.close()
          return
        }
        if (!opened.resumed) {
          // A fresh room has a new PIN, which the phones don't know.
          socket.close()
          this.#finish("the server didn't have the room any more")
          return
        }
        this.#resumeToken = opened.resumeToken
        this.#attach(socket, generation, pending)
        AppLogger.buzzer.info(`Took the external buzzer room back (attempt ${attempt})`)
        this.onStatusChange?.({ kind: 'connected' })
        return
      } catch (error) {
        if (error instanceof BuzzerBackendError && error.isUnreachable) {
          AppLogger.buzzer.debug(`Reconnect attempt ${attempt} failed: ${error.message}`)
          delay = Math.min(delay * 2, MAX_BACKOFF_MS)
        } else {
          this.#finish(`reconnect refused: ${errorText(error)}`)
          return
        }
      }
    }
    if (generation === this.#generation) this.#finish('grace period over')
  }

  #finish(reason: string): void {
    AppLogger.buzzer.warning(`External buzzer room ended: ${reason}`)
    this.#generation += 1
    this.#isConnected = false
    this.#socket?.close()
    this.#socket = undefined
    this.#listeners.clear()
    this.#watchdog?.cancel()
    this.#watchdog = undefined
    this.onStatusChange?.({ kind: 'ended', reason })
  }

  /**
   * The server pings every few seconds; a connection that has gone quiet for the host TTL is
   * treated as dropped even if it looks open.
   */
  #startWatchdog(generation: number): void {
    const tick = () => {
      if (generation !== this.#generation) return
      if (
        this.#isConnected &&
        this.deps.clock.now() - this.#lastReceived > HOST_TTL_MS &&
        this.#socket !== undefined
      ) {
        AppLogger.buzzer.warning(
          `No message from the buzzer server for ${HOST_TTL_MS / 1000}s; reconnecting`,
        )
        void this.#reconnect(generation)
      }
      this.#watchdog = this.deps.scheduler.schedule(HOST_PING_INTERVAL_MS, tick)
    }
    this.#watchdog = this.deps.scheduler.schedule(HOST_PING_INTERVAL_MS, tick)
  }
}
