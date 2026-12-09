// Port of Macpardy's RemoteBuzzerBackendTests: the self-hosted server backend against a fake
// host-protocol server.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { BuzzerRoomEvent } from '../../core/buzzer/room/BuzzerRoomEvent'
import { HOST_PROTOCOL_VERSION } from '../../core/buzzerHost/constants'
import { captureLogsAsync } from '../../core/logging/captureLogs'
import { parseExternalServerURL, type ExternalServerAddress } from '../../core/settings/appSettings'
import { fixedClock, type FixedClock } from '../../core/util/clock'
import { testScheduler, type TestScheduler } from '../../core/util/scheduler'
import { InMemoryHostTokenStore } from '../persistence/HostTokenStore'
import { BuzzerBackendError, type BuzzerConnectionStatus } from './BuzzerBackend'
import type { HostSocketFactory } from './HostSocket'
import { clampedGraceMs, hostUrlFor, RemoteBackend, remoteJoinUrl } from './RemoteBackend'
import { FakeHostServer } from './testing/FakeHostServer'

const START_MS = 1_000_000_000
const TEAM = '6F9619FF-8B86-D011-B42D-00C04FC964FF'

const tick = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve)
  })

let server: FakeHostServer
let tokenStore: InMemoryHostTokenStore
let clock: FixedClock
let scheduler: TestScheduler
let addressText: string
let statuses: BuzzerConnectionStatus[]
let backend: RemoteBackend

function makeBackend(socketFactory: HostSocketFactory = server.makeSocket): RemoteBackend {
  const made = new RemoteBackend({
    address: (): ExternalServerAddress | undefined => parseExternalServerURL(addressText),
    tokenStore,
    socketFactory,
    clock,
    scheduler,
    // "Sleeping" only moves the clock, so reconnect tests don't wait.
    sleep: async (ms) => {
      clock.advance(ms)
      await tick()
    },
    clientName: 'Openpardy/test',
  })
  made.onStatusChange = (status) => statuses.push(status)
  return made
}

async function waitUntil(description: string, condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 500 && !condition(); attempt++) await tick()
  expect(condition(), `Timed out waiting for ${description}`).toBe(true)
}

async function startFails(): Promise<BuzzerBackendError> {
  try {
    await backend.start()
  } catch (error) {
    if (error instanceof BuzzerBackendError) return error
    throw error
  }
  throw new Error('Expected start() to fail')
}

const ended = () => statuses.at(-1)?.kind === 'ended'

/** Collects room events from a session. */
function recordEvents(session: { onEvent(listener: (event: BuzzerRoomEvent) => void): unknown }) {
  const events: BuzzerRoomEvent[] = []
  session.onEvent((event) => events.push(event))
  return events
}

beforeEach(() => {
  addressText = 'https://buzz.example.org'
  server = new FakeHostServer()
  tokenStore = new InMemoryHostTokenStore(server.token)
  clock = fixedClock(START_MS)
  scheduler = testScheduler(clock)
  statuses = []
  backend = makeBackend()
})

afterEach(async () => {
  await backend.stop()
})

describe('RemoteBackend URLs', () => {
  it('builds the host and join URLs from the entered address', () => {
    expect(hostUrlFor('https://buzz.example.org/sub')).toBe('wss://buzz.example.org/sub/host')
    expect(hostUrlFor('http://localhost:8472')).toBe('ws://localhost:8472/host')
    expect(remoteJoinUrl('https://buzz.example.org', 'ABC123')).toBe(
      'https://buzz.example.org?code=ABC123',
    )
  })

  it('keeps the grace period to 30–60 s', () => {
    expect(clampedGraceMs(5)).toBe(30_000)
    expect(clampedGraceMs(45)).toBe(45_000)
    expect(clampedGraceMs(600)).toBe(60_000)
  })
})

describe('RemoteBackend', () => {
  // MARK: Opening a room

  it('opens a room and builds URLs from the entered address', async () => {
    const session = await backend.start()

    expect(session.joinCode).toBe('ABC123')
    expect(session.baseUrl).toBe('https://buzz.example.org')
    expect(session.joinUrl).toBe('https://buzz.example.org?code=ABC123')
    expect(server.urls).toEqual(['wss://buzz.example.org/host'])
    expect(server.hellos[0]).toEqual({
      token: server.token,
      version: HOST_PROTOCOL_VERSION,
      client: 'Openpardy/test',
    })
  })

  it('keeps a path in the address in both URLs', async () => {
    addressText = 'buzz.example.org/openpardy/'
    const session = await backend.start()

    expect(server.urls[0]).toBe('wss://buzz.example.org/openpardy/host')
    expect(session.joinUrl).toBe('https://buzz.example.org/openpardy?code=ABC123')
  })

  // MARK: Commands and events

  it('turns commands into host messages', async () => {
    await backend.start()
    const team = { id: TEAM, name: 'Blue', color: '#3373F2', claimed: false }

    backend.updateTeams([team])
    backend.updateScores({ [TEAM]: 200 })
    backend.setBuzzerMode('armed')
    backend.markWrong(TEAM)
    backend.markCorrect()
    backend.setResponseTimer(TEAM, 5)
    backend.openWagering({ [TEAM]: 400 }, {})
    backend.closeWagering()
    backend.setWager(TEAM, 100)
    backend.setAnswering('open', { [TEAM]: 'x' })
    backend.removePhone(TEAM)
    backend.broadcastPhase('question')

    expect(server.commands).toEqual([
      { type: 'updateTeams', teams: [team] },
      { type: 'updateScores', scores: { [TEAM]: 200 } },
      { type: 'setBuzzerMode', mode: 'armed' },
      { type: 'markWrong', teamId: TEAM },
      { type: 'markCorrect' },
      { type: 'setResponseTimer', teamId: TEAM, seconds: 5 },
      { type: 'openWagering', limits: { [TEAM]: 400 }, wagers: {} },
      { type: 'closeWagering' },
      { type: 'setWager', teamId: TEAM, amount: 100 },
      { type: 'setAnswering', window: 'open', answers: { [TEAM]: 'x' } },
      { type: 'removePhone', teamId: TEAM },
      { type: 'broadcastPhase', phase: 'question' },
    ])
  })

  it('passes server events on as room events', async () => {
    const session = await backend.start()
    const events = recordEvents(session)

    server.push({ type: 'connectedCount', count: 2 })
    server.push({ type: 'claimedTeams', teamIds: new Set([TEAM]) })
    server.push({ type: 'firstBuzz', teamId: TEAM })
    server.push({ type: 'wager', submission: { teamId: TEAM, amount: 50 } })
    server.push({ type: 'answer', submission: { teamId: TEAM, answer: 'What is Swift?' } })
    await waitUntil('five events', () => events.length === 5)

    expect(events).toEqual([
      { kind: 'connectedCount', count: 2 },
      { kind: 'claimedTeams', teamIds: new Set([TEAM]) },
      { kind: 'firstBuzz', teamId: TEAM },
      { kind: 'wager', submission: { teamId: TEAM, amount: 50 } },
      { kind: 'answer', submission: { teamId: TEAM, answer: 'What is Swift?' } },
    ])
  })

  it('answers ping with pong', async () => {
    await backend.start()
    server.push({ type: 'ping' })
    await waitUntil('pong', () => server.commands.some((command) => command.type === 'pong'))
  })

  it('closes the room on stop and stops reporting events', async () => {
    const session = await backend.start()
    const events = recordEvents(session)
    const socket = server.currentSocket
    await backend.stop()

    expect(server.commands).toContainEqual({ type: 'closeRoom' })
    expect(socket?.isClosed).toBe(true)
    server.push({ type: 'connectedCount', count: 1 })
    await tick()
    expect(events).toEqual([])
    expect(statuses, "A deliberate stop isn't a status change").toEqual([])
  })

  it('drops commands after stop', async () => {
    await backend.start()
    await backend.stop()
    server.clearCommands()
    backend.markCorrect()
    expect(server.commands).toEqual([])
  })

  // MARK: Errors

  it('maps errors from the server', async () => {
    const cases = [
      ['badToken', 'control.buzzer.error.bad_token'],
      ['rateLimited', 'control.buzzer.error.rate_limited'],
      ['unsupportedVersion', 'control.buzzer.error.unsupported_version'],
      ['serverFull', 'control.buzzer.error.server_full'],
    ] as const
    for (const [code, key] of cases) {
      server.helloError = code
      expect((await startFails()).key).toBe(key)
      expect(server.currentSocket?.isClosed).toBe(true)
    }
  })

  it('reports a wrong token as badToken', async () => {
    await tokenStore.setToken('not-the-token-at-all')
    expect((await startFails()).key).toBe('control.buzzer.error.bad_token')
  })

  it('reports an unreachable server with a reason', async () => {
    server.reachable = false
    const error = await startFails()
    expect(error.isUnreachable).toBe(true)
    expect(error.args[0]).not.toBe('')
  })

  it('times out a server that never answers hello', async () => {
    // A server that accepts the connection and then says nothing.
    backend = makeBackend((url) => {
      server.urls.push(url)
      return {
        onMessage: undefined,
        onClose: undefined,
        connect: () => Promise.resolve(),
        send: () => Promise.resolve(),
        close: () => undefined,
      }
    })
    const failure = startFails()
    await tick()
    scheduler.advance(10_000)
    const error = await failure
    expect(error.isUnreachable).toBe(true)
  })

  it('is not configured without a usable address or a token', async () => {
    await tokenStore.setToken('')
    expect((await startFails()).key).toBe('control.buzzer.error.not_configured')

    await tokenStore.setToken(server.token)
    addressText = 'http://buzz.example.org'
    expect((await startFails()).key).toBe('control.buzzer.error.not_configured')
    expect(server.urls, 'Nothing should connect without a usable https address').toEqual([])
  })

  it('has a translated message for every error', () => {
    const errors = [
      BuzzerBackendError.notConfigured(),
      BuzzerBackendError.badToken(),
      BuzzerBackendError.rateLimited(),
      BuzzerBackendError.unsupportedVersion(),
      BuzzerBackendError.serverFull(),
      BuzzerBackendError.roomNotFound(),
      BuzzerBackendError.unreachable('offline'),
    ]
    for (const error of errors) {
      expect(error.message).not.toBe('')
      expect(error.message.startsWith('control.buzzer.error')).toBe(false)
    }
  })

  // MARK: Drop and resume

  it('reconnects with the resume token after a drop and reports status', async () => {
    const session = await backend.start()
    const events = recordEvents(session)

    server.dropConnection()
    await waitUntil('reconnect', () => statuses.length === 2)
    expect(statuses).toEqual([{ kind: 'reconnecting' }, { kind: 'connected' }])

    expect(server.hellos).toHaveLength(2)
    expect(server.hellos.at(-1)?.resumeToken).toBe('resume-1')
    expect(server.urls).toHaveLength(2)

    // The same event subscription keeps working, and commands flow again.
    server.push({ type: 'connectedCount', count: 3 })
    await waitUntil('event', () => events.length === 1)
    expect(events).toEqual([{ kind: 'connectedCount', count: 3 }])
    backend.markCorrect()
    expect(server.commands).toContainEqual({ type: 'markCorrect' })
  })

  it('drops commands while the connection is down', async () => {
    await backend.start()
    server.reachable = false
    server.dropConnection()
    await waitUntil('reconnecting', () => statuses.some((status) => status.kind === 'reconnecting'))

    backend.markCorrect()
    expect(server.commands).not.toContainEqual({ type: 'markCorrect' })
  })

  it('retries with backoff until the server answers', async () => {
    await backend.start()
    server.failingConnects = 3
    server.dropConnection()

    await waitUntil('reconnect', () => statuses.at(-1)?.kind === 'connected')
    expect(statuses).toEqual([{ kind: 'reconnecting' }, { kind: 'connected' }])
    expect(
      server.urls,
      'the first connection, three failures, then the one that worked',
    ).toHaveLength(5)
    // 1 s, 2 s, 4 s, then 5 s (capped).
    expect(clock.now() - START_MS).toBe(12_000)
  })

  it('ends the room when the grace period runs out', async () => {
    server.gracePeriod = 30
    const session = await backend.start()
    const events = recordEvents(session)
    server.reachable = false
    server.dropConnection()

    await waitUntil('room ended', ended)
    expect(statuses[0]).toEqual({ kind: 'reconnecting' })
    expect(clock.now() - START_MS).toBeGreaterThanOrEqual(30_000)

    server.push({ type: 'connectedCount', count: 1 })
    await tick()
    expect(events, 'No events once the room ends').toEqual([])
  })

  it('ends the room at once when the server no longer has it', async () => {
    await backend.start()
    server.roomExists = false
    server.dropConnection()

    await waitUntil('room ended', ended)
    expect(server.hellos, 'Only one resume attempt').toHaveLength(2)
  })

  it('ends the room without reconnecting when the server closes it', async () => {
    await backend.start()
    server.push({ type: 'roomClosed', reason: 'shutdown' })

    await waitUntil('room ended', ended)
    expect(server.hellos).toHaveLength(1)
  })

  it('reconnects when the server goes quiet for the host TTL', async () => {
    await backend.start()
    scheduler.advance(25_000)
    await waitUntil('reconnect', () => statuses.at(-1)?.kind === 'connected')
    expect(statuses).toEqual([{ kind: 'reconnecting' }, { kind: 'connected' }])
  })

  // MARK: Privacy

  it('never logs the host token or the resume token', async () => {
    const log = await captureLogsAsync(async () => {
      await backend.start()
      server.dropConnection()
      await waitUntil('reconnect', () => statuses.at(-1)?.kind === 'connected')
      await tokenStore.setToken('another-secret-token-9876')
      await backend.stop()
    })
    expect(log.messages.length).toBeGreaterThan(0)
    for (const secret of [server.token, 'another-secret-token-9876', server.resumeToken]) {
      expect(log.messages.some((message) => message.includes(secret))).toBe(false)
    }
  })
})
