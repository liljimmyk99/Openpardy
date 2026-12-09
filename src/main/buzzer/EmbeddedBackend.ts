// The built-in buzzer server (Macpardy `EmbeddedBuzzerBackend`): a `BuzzerRoom` behind
// `BuzzerHttpServer`, for phones on the same network as the host's computer.
//
// • Picks the local IPv4 address and builds the page and join URLs
// • Generates the Game PIN (a self-hosted server owns its own)
// • Reads the port from Settings at every start
// • Starts and stops the room and its listener
// • Logs changes to the computer's own network while running

import type { BuzzerMode } from '../../core/buzzer/engine'
import type { FinalAnswerWindow } from '../../core/buzzer/finalAnswerBook'
import { generateJoinCode } from '../../core/buzzer/joinCode'
import type { BuzzerTeam } from '../../core/buzzer/messages'
import {
  describeAddress,
  preferredAddress,
  type LocalAddress,
} from '../../core/buzzer/preferredAddress'
import { BuzzerRoom } from '../../core/buzzer/room/BuzzerRoom'
import type { Clock } from '../../core/util/clock'
import type { RandomInt } from '../../core/util/random'
import type { Scheduler } from '../../core/util/scheduler'
import { AppLogger } from '../logging/AppLogger'
import {
  BuzzerBackendError,
  type BuzzerBackend,
  type BuzzerBackendSession,
  type BuzzerConnectionStatus,
} from './BuzzerBackend'
import { BuzzerHttpServer, type KeepAwake } from './BuzzerHttpServer'
import { describeNodeError } from './disconnectReasonNode'
import { NetworkWatcher } from './NetworkWatcher'

export interface EmbeddedBackendDeps {
  /** The port from Settings, read at every start. */
  readonly port: () => number
  readonly pagePath: string
  readonly addresses: () => readonly LocalAddress[]
  readonly clock: Clock
  readonly scheduler: Scheduler
  readonly randomInt: RandomInt
  readonly keepAwake?: KeepAwake
  /** `0.0.0.0` unless a test binds to loopback. */
  readonly host?: string
}

/** The bare page address and the full join link for a server at `ip:port`. */
export function joinUrls(ip: string, port: number, code: string): { base: string; join: string } {
  return { base: `http://${ip}:${port}`, join: `http://${ip}:${port}?code=${code}` }
}

export class EmbeddedBackend implements BuzzerBackend {
  /** The built-in server is always reachable; nothing to report. */
  onStatusChange: ((status: BuzzerConnectionStatus) => void) | undefined
  #server: BuzzerHttpServer | undefined
  #room: BuzzerRoom | undefined
  readonly #watcher: NetworkWatcher

  constructor(private readonly deps: EmbeddedBackendDeps) {
    this.#watcher = new NetworkWatcher({
      addresses: deps.addresses,
      scheduler: deps.scheduler,
      logger: AppLogger.network,
    })
  }

  async start(): Promise<BuzzerBackendSession> {
    await this.stop()
    // Resolve the local IP before starting so the URL is ready immediately.
    const addresses = this.deps.addresses()
    const address = preferredAddress(addresses)
    if (address === undefined) {
      const candidates = addresses.length === 0 ? 'none' : addresses.map(describeAddress).join(', ')
      AppLogger.network.error(
        `Buzzer server not started: no usable local IPv4 address. Interfaces: ${candidates}`,
      )
      throw BuzzerBackendError.noLocalAddress()
    }
    const code = generateJoinCode(this.deps.randomInt)
    const port = this.deps.port()
    const room = new BuzzerRoom({
      joinCode: code,
      logger: AppLogger.buzzer,
      clock: this.deps.clock,
      scheduler: this.deps.scheduler,
      randomIndex: this.deps.randomInt,
    })
    const server = new BuzzerHttpServer({
      room,
      port,
      pagePath: this.deps.pagePath,
      ...(this.deps.host === undefined ? {} : { host: this.deps.host }),
      ...(this.deps.keepAwake === undefined ? {} : { keepAwake: this.deps.keepAwake }),
    })
    let listening: number
    try {
      listening = await server.start()
    } catch (error) {
      const detail = describeNodeError(error)
      AppLogger.buzzer.error(`Failed to start the buzzer server on port ${port}: ${detail}`)
      room.stop()
      throw BuzzerBackendError.listenerFailed(port, detail)
    }
    this.#server = server
    this.#room = room
    const urls = joinUrls(address.ip, listening, code)
    const others = addresses.filter((other) => other !== address).map(describeAddress)
    AppLogger.buzzer.info(
      `Buzzer server started at ${urls.base} on ${address.interface}` +
        (others.length === 0 ? '' : ` (other interfaces: ${others.join(', ')})`),
    )
    this.#watcher.start()
    return {
      joinCode: code,
      baseUrl: urls.base,
      joinUrl: urls.join,
      onEvent: (listener) => room.onEvent(listener),
    }
  }

  async stop(): Promise<void> {
    this.#watcher.stop()
    const server = this.#server
    this.#server = undefined
    this.#room = undefined
    await server?.stop()
  }

  updateTeams(teams: readonly BuzzerTeam[]): void {
    this.#room?.updateTeams(teams)
  }
  updateScores(scores: Readonly<Record<string, number>>): void {
    this.#room?.updateScores(scores)
  }
  setBuzzerMode(mode: BuzzerMode): void {
    this.#room?.setBuzzerMode(mode)
  }
  markWrong(teamId: string): void {
    this.#room?.markWrong(teamId)
  }
  markCorrect(): void {
    this.#room?.markCorrect()
  }
  setResponseTimer(teamId: string | undefined, seconds: number): void {
    this.#room?.setResponseTimer(teamId, seconds)
  }
  openWagering(
    limits: Readonly<Record<string, number>>,
    wagers: Readonly<Record<string, number>>,
  ): void {
    this.#room?.openWagering(limits, wagers)
  }
  closeWagering(): void {
    this.#room?.closeWagering()
  }
  setWager(teamId: string, amount: number | undefined): void {
    this.#room?.setWager(teamId, amount)
  }
  setAnswering(window: FinalAnswerWindow, answers: Readonly<Record<string, string>>): void {
    this.#room?.setAnswering(window, answers)
  }
  removePhone(teamId: string): void {
    this.#room?.removePhone(teamId)
  }
  broadcastPhase(phase: string): void {
    this.#room?.broadcast({ type: 'state', phase })
  }
}
