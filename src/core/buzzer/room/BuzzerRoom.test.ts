// The room's rules with fake phones and a test clock: no network, no sleeps. Ported from
// BuzzerCoreTests `BuzzerRoomTests`.

import { beforeEach, describe, expect, it } from 'vitest'
import type { LogEntry } from '../../logging/logEntry'
import { fixedClock } from '../../util/clock'
import { fixedRandom } from '../../util/random'
import { testScheduler, type TestScheduler } from '../../util/scheduler'
import {
  HEARTBEAT_TTL_MS,
  JOIN_TTL_MS,
  MAX_CLAIM_ATTEMPTS,
  MAX_CODE_ATTEMPTS,
  MAX_UI_EVENTS,
  MINIMUM_PROTOCOL_VERSION,
  PING_INTERVAL_MS,
  PROTOCOL_VERSION,
  RATE_LIMIT_LOCKOUT_MS,
  TIE_WINDOW_MS,
} from '../constants'
import type { BuzzerPhoneState } from '../engine'
import { FINAL_ANSWER_MAX_LENGTH } from '../finalAnswerBook'
import type { BuzzerTeam, ServerMessage } from '../messages'
import { FakeConnection, recordingLogger } from '../testing'
import { BuzzerRoom } from './BuzzerRoom'
import type { BuzzerRoomEvent } from './BuzzerRoomEvent'

const pin = 'ABC123'
const red: BuzzerTeam = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Red',
  color: '#FF0000',
  claimed: false,
}
const blue: BuzzerTeam = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Blue',
  color: '#0000FF',
  claimed: false,
}

let scheduler: TestScheduler
let lines: LogEntry[]
let room: BuzzerRoom
let events: BuzzerRoomEvent[]

beforeEach(() => {
  scheduler = testScheduler(fixedClock(1_000_000_000))
  const recording = recordingLogger(scheduler.clock)
  lines = recording.lines
  room = new BuzzerRoom({
    joinCode: pin,
    logger: recording.logger,
    clock: scheduler.clock,
    scheduler,
    randomIndex: fixedRandom(0),
  })
  events = []
  room.onEvent((event) => events.push(event))
  room.updateTeams([red, blue])
})

/** Stops the room and returns every event it sent (Swift's `stopAndCollectEvents`). */
function stopAndCollectEvents(): BuzzerRoomEvent[] {
  room.stop()
  return events
}

/** A phone that connected and sent `join`. */
function joinedPhone(
  options: { remoteKey?: string; device?: string; code?: string; version?: number } = {},
): FakeConnection {
  const phone = new FakeConnection(options.remoteKey)
  room.connect(phone)
  room.receive(
    {
      type: 'join',
      code: options.code ?? pin,
      version: options.version ?? PROTOCOL_VERSION,
      ...(options.device === undefined ? {} : { device: options.device }),
    },
    phone.id,
  )
  return phone
}

/** A joined phone holding `team`. */
function phoneHolding(
  team: BuzzerTeam,
  options: { remoteKey?: string; device?: string } = {},
): FakeConnection {
  const phone = joinedPhone(options)
  room.receive({ type: 'claim', teamId: team.id }, phone.id)
  return phone
}

function teams(claimed: string[] = []): BuzzerTeam[] {
  return [red, blue].map((team) => ({ ...team, claimed: claimed.includes(team.id) }))
}

function buzzerStates(phone: FakeConnection): BuzzerPhoneState[] {
  return phone.messages.flatMap((message) =>
    message.type === 'buzzerState' ? [message.state] : [],
  )
}

function lastOfKind<K extends BuzzerRoomEvent['kind']>(
  list: BuzzerRoomEvent[],
  kind: K,
): Extract<BuzzerRoomEvent, { kind: K }> | undefined {
  return list
    .filter((event): event is Extract<BuzzerRoomEvent, { kind: K }> => event.kind === kind)
    .at(-1)
}

const joinAccepted = (claimed: string[] = []): ServerMessage => ({
  type: 'joinAccepted',
  teams: teams(claimed),
})

describe('BuzzerRoom', () => {
  describe('join', () => {
    it('accepts the right PIN with the teams', () => {
      const phone = joinedPhone()
      expect(phone.messages).toEqual([joinAccepted()])
      expect(phone.isClosed).toBe(false)
      expect(room.isConnected(phone.id)).toBe(true)
      const counts = stopAndCollectEvents().filter((event) => event.kind === 'connectedCount')
      expect(counts).toEqual([
        { kind: 'connectedCount', count: 0 }, // socket open, not joined
        { kind: 'connectedCount', count: 1 }, // joined
      ])
    })

    it('rejects a wrong PIN and closes the connection', () => {
      const phone = joinedPhone({ code: 'WRONG1' })
      expect(phone.sent).toEqual([
        { message: { type: 'joinRejected', reason: 'invalidCode' }, closeAfterSending: true },
      ])
      expect(room.isConnected(phone.id)).toBe(false)
      expect(lines.some((line) => line.message.includes('join rejected (invalidCode)'))).toBe(true)
    })

    it('rejects an old page version', () => {
      const phone = joinedPhone({ version: MINIMUM_PROTOCOL_VERSION - 1 })
      expect(phone.sent).toEqual([
        {
          message: { type: 'joinRejected', reason: 'unsupportedVersion' },
          closeAfterSending: true,
        },
      ])
      expect(room.isConnected(phone.id)).toBe(false)
    })

    it('still lets the oldest supported page version join', () => {
      const phone = joinedPhone({ version: MINIMUM_PROTOCOL_VERSION })
      expect(phone.messages).toEqual([joinAccepted()])
    })

    it('blocks an address after too many wrong PINs until the lockout ends', () => {
      for (let i = 0; i < MAX_CODE_ATTEMPTS; i++) {
        expect(joinedPhone({ code: 'WRONG1' }).messages).toEqual([
          { type: 'joinRejected', reason: 'invalidCode' },
        ])
      }
      expect(joinedPhone({ code: 'WRONG1' }).messages).toEqual([
        { type: 'joinRejected', reason: 'rateLimited' },
      ])
      // Even the right PIN is refused while blocked…
      expect(joinedPhone().messages).toEqual([{ type: 'joinRejected', reason: 'rateLimited' }])
      // …but another address isn't affected.
      expect(joinedPhone({ remoteKey: '192.168.1.11' }).messages).toEqual([joinAccepted()])
      scheduler.advance(RATE_LIMIT_LOCKOUT_MS + 1000)
      expect(joinedPhone().messages).toEqual([joinAccepted()])
    })

    it('ignores messages before the join', () => {
      const phone = new FakeConnection()
      room.connect(phone)
      room.receive({ type: 'claim', teamId: red.id }, phone.id)
      room.receive({ type: 'buzz' }, phone.id)
      expect(phone.messages).toEqual([])
    })

    it('ignores and logs undecodable text', () => {
      const phone = joinedPhone()
      phone.clear()
      room.receiveText('{"type":"nope"}', phone.id)
      expect(phone.messages).toEqual([])
      expect(room.isConnected(phone.id)).toBe(true)
      expect(
        lines.some(
          (line) =>
            line.level === 'warning' && line.message.startsWith('Ignored an undecodable message'),
        ),
      ).toBe(true)
    })

    it('decodes JSON text', () => {
      const phone = new FakeConnection()
      room.connect(phone)
      room.receiveText(`{"type":"join","code":"${pin}","version":${PROTOCOL_VERSION}}`, phone.id)
      expect(phone.messages).toEqual([joinAccepted()])
    })
  })

  describe('claims', () => {
    it('claims a free team', () => {
      const phone = joinedPhone()
      phone.clear()
      room.receive({ type: 'claim', teamId: red.id }, phone.id)
      expect(phone.messages).toEqual([
        { type: 'claimAccepted', teamId: red.id },
        { type: 'buzzerState', state: 'waiting' },
        { type: 'teams', teams: teams([red.id]) },
      ])
      expect(stopAndCollectEvents()).toContainEqual({
        kind: 'claimedTeams',
        teamIds: new Set([red.id]),
      })
    })

    it('refuses a team another phone holds', () => {
      phoneHolding(red)
      const second = joinedPhone({ remoteKey: '192.168.1.11' })
      second.clear()
      room.receive({ type: 'claim', teamId: red.id }, second.id)
      expect(second.messages).toEqual([
        { type: 'teams', teams: teams([red.id]) },
        { type: 'claimRejected', reason: 'taken' },
      ])
    })

    it('refuses an unknown team', () => {
      const phone = joinedPhone()
      phone.clear()
      room.receive({ type: 'claim', teamId: '33333333-3333-4333-8333-333333333333' }, phone.id)
      expect(phone.lastMessage).toEqual({ type: 'claimRejected', reason: 'invalidTeam' })
    })

    it('rate limits claims per address', () => {
      const phone = joinedPhone()
      for (let i = 0; i < MAX_CLAIM_ATTEMPTS; i++) {
        room.receive({ type: 'claim', teamId: red.id }, phone.id)
      }
      phone.clear()
      room.receive({ type: 'claim', teamId: blue.id }, phone.id)
      expect(phone.messages).toEqual([{ type: 'claimRejected', reason: 'rateLimited' }])
    })

    it('frees the team on disconnect', () => {
      const phone = phoneHolding(red)
      const watcher = joinedPhone({ remoteKey: '192.168.1.11' })
      watcher.clear()
      room.disconnect(phone.id, { kind: 'connectionEnded' })
      expect(watcher.messages).toEqual([{ type: 'teams', teams: teams() }])
      expect(lastOfKind(stopAndCollectEvents(), 'claimedTeams')?.teamIds).toEqual(new Set())
    })

    it('gives a rejoining device its team back', () => {
      const first = phoneHolding(red, { device: 'tab-1' })
      room.disconnect(first.id, { kind: 'connectionEnded' })
      const second = joinedPhone({ device: 'tab-1' })
      expect(second.messages.slice(0, 2)).toEqual([
        joinAccepted(),
        { type: 'claimAccepted', teamId: red.id },
      ])
      expect(lines.some((line) => line.message.startsWith('Team restored on rejoin'))).toBe(true)
    })

    it('lets a rejoining device take its team from its older connection', () => {
      const old = phoneHolding(red, { device: 'tab-1' })
      const fresh = joinedPhone({ device: 'tab-1' })
      expect(fresh.messages).toContainEqual({ type: 'claimAccepted', teamId: red.id })
      expect(old.closeReason).toEqual({ kind: 'replacedByNewConnection' })
      expect(room.isConnected(old.id)).toBe(false)
    })

    it('does not restore the team to another device', () => {
      const first = phoneHolding(red, { device: 'tab-1' })
      room.disconnect(first.id, { kind: 'connectionEnded' })
      phoneHolding(red, { remoteKey: '192.168.1.11', device: 'tab-2' })
      const back = joinedPhone({ device: 'tab-1' })
      // Silent: the phone just picks a team again.
      expect(back.messages).toEqual([joinAccepted([red.id])])
    })

    it('tells a removed phone and frees its team', () => {
      const phone = phoneHolding(red, { device: 'tab-1' })
      phone.clear()
      room.removePhone(red.id)
      expect(phone.sent).toEqual([{ message: { type: 'removed' }, closeAfterSending: true }])
      // The host removed it, so rejoining doesn't bring the team back.
      expect(joinedPhone({ device: 'tab-1' }).messages).toEqual([joinAccepted()])
    })

    it('sends a renamed team to phones and uses the new name in logs', () => {
      const phone = phoneHolding(red)
      phone.clear()
      room.updateTeams([{ ...red, name: 'Crimson' }, blue])
      expect(phone.messages).toEqual([
        {
          type: 'teams',
          teams: [
            { ...red, name: 'Crimson', claimed: true },
            { ...blue, claimed: false },
          ],
        },
      ])
      room.receive({ type: 'buzz' }, phone.id)
      expect(lines.at(-1)?.team).toBe('Crimson')
    })

    it('drops the claim on a removed team', () => {
      phoneHolding(red)
      room.updateTeams([blue])
      expect(lastOfKind(stopAndCollectEvents(), 'claimedTeams')?.teamIds).toEqual(new Set())
    })
  })

  describe('host away', () => {
    it('shows phones unavailable and ignores buzzes', () => {
      const phone = phoneHolding(red)
      room.setBuzzerMode('armed')
      phone.clear()
      room.setHostAway(true)
      expect(buzzerStates(phone)).toEqual(['unavailable'])
      phone.clear()
      room.receive({ type: 'buzz' }, phone.id)
      expect(phone.messages).toEqual([])
    })

    it('restores the real buzzer state when the host is back', () => {
      const phone = phoneHolding(red)
      room.setBuzzerMode('armed')
      room.setHostAway(true)
      phone.clear()
      room.setHostAway(false)
      expect(buzzerStates(phone)).toEqual(['armed'])
      room.receive({ type: 'buzz' }, phone.id)
      scheduler.advance(TIE_WINDOW_MS + 10)
      expect(buzzerStates(phone).at(-1)).toBe('first')
    })

    it('shows unavailable to a phone that claims while the host is away', () => {
      room.setBuzzerMode('armed')
      room.setHostAway(true)
      expect(buzzerStates(phoneHolding(blue))).toEqual(['unavailable'])
    })
  })

  describe('heartbeat', () => {
    it('pings joined phones', () => {
      room.start()
      const phone = joinedPhone()
      phone.clear()
      scheduler.advance(PING_INTERVAL_MS)
      expect(phone.messages).toEqual([{ type: 'ping' }])
    })

    it('evicts a phone that stops answering and frees its team', () => {
      room.start()
      const phone = phoneHolding(red)
      scheduler.advance(HEARTBEAT_TTL_MS + PING_INTERVAL_MS)
      expect(phone.closeReason?.kind).toBe('heartbeatTimeout')
      expect(room.isConnected(phone.id)).toBe(false)
      expect(lastOfKind(stopAndCollectEvents(), 'claimedTeams')?.teamIds).toEqual(new Set())
    })

    it('keeps a phone that pongs connected', () => {
      room.start()
      const phone = joinedPhone()
      for (let second = 1; second <= (HEARTBEAT_TTL_MS / 1000) * 2; second++) {
        scheduler.advance(1000)
        // Alternate the message and the WebSocket frame.
        if (second % 2 === 0) room.receive({ type: 'pong' }, phone.id)
        else room.receivedPong(phone.id)
      }
      expect(phone.isClosed).toBe(false)
      expect(room.isConnected(phone.id)).toBe(true)
    })

    it('closes a socket that never joins', () => {
      room.start()
      const phone = new FakeConnection()
      room.connect(phone)
      scheduler.advance(JOIN_TTL_MS + PING_INTERVAL_MS)
      expect(phone.closeReason?.kind).toBe('neverJoined')
      expect(phone.messages).toEqual([])
    })

    it('does not beat before start', () => {
      joinedPhone()
      expect(scheduler.pendingCount()).toBe(0)
    })
  })

  describe('buzzing', () => {
    it('answers a buzz before the buzzers are armed with too early', () => {
      const phone = phoneHolding(red)
      phone.clear()
      room.receive({ type: 'buzz' }, phone.id)
      expect(phone.messages).toEqual([{ type: 'buzzerState', state: 'tooEarly' }])
    })

    it('gives the first buzz the win after the tie window', () => {
      const redPhone = phoneHolding(red)
      const bluePhone = phoneHolding(blue, { remoteKey: '192.168.1.11' })
      room.setBuzzerMode('armed')
      room.receive({ type: 'buzz' }, redPhone.id)
      expect(buzzerStates(redPhone).at(-1)).toBe('pressed')
      scheduler.advance(TIE_WINDOW_MS)
      expect(buzzerStates(redPhone).at(-1)).toBe('first')
      expect(buzzerStates(bluePhone).at(-1)).toBe('waiting')
      expect(lastOfKind(stopAndCollectEvents(), 'firstBuzz')?.teamId).toBe(red.id)
    })

    it('gives a tie to the lower score', () => {
      const redPhone = phoneHolding(red)
      const bluePhone = phoneHolding(blue, { remoteKey: '192.168.1.11' })
      room.updateScores({ [red.id]: 800, [blue.id]: 200 })
      room.setBuzzerMode('armed')
      room.receive({ type: 'buzz' }, redPhone.id)
      scheduler.advance(TIE_WINDOW_MS / 2)
      room.receive({ type: 'buzz' }, bluePhone.id)
      scheduler.advance(TIE_WINDOW_MS)
      expect(buzzerStates(bluePhone).at(-1)).toBe('first')
      expect(buzzerStates(redPhone).at(-1)).toBe('waiting')
      expect(lines.some((line) => line.message.includes("tie between 'Red', 'Blue' broken"))).toBe(
        true,
      )
    })

    it('does not count a buzz after the tie window', () => {
      const redPhone = phoneHolding(red)
      const bluePhone = phoneHolding(blue, { remoteKey: '192.168.1.11' })
      room.updateScores({ [red.id]: 800, [blue.id]: 200 })
      room.setBuzzerMode('armed')
      room.receive({ type: 'buzz' }, redPhone.id)
      scheduler.advance(TIE_WINDOW_MS)
      room.receive({ type: 'buzz' }, bluePhone.id)
      expect(buzzerStates(redPhone).at(-1)).toBe('first')
    })

    it('cancels the tie window on a mode change', () => {
      const redPhone = phoneHolding(red)
      room.setBuzzerMode('armed')
      room.receive({ type: 'buzz' }, redPhone.id)
      room.setBuzzerMode('disabled')
      scheduler.advance(TIE_WINDOW_MS)
      expect(buzzerStates(redPhone).at(-1)).toBe('waiting')
      expect(scheduler.pendingCount()).toBe(0)
      expect(stopAndCollectEvents()).not.toContainEqual({ kind: 'firstBuzz', teamId: red.id })
    })

    it('locks a wrong team out and re-arms the others', () => {
      const redPhone = phoneHolding(red)
      const bluePhone = phoneHolding(blue, { remoteKey: '192.168.1.11' })
      room.setBuzzerMode('armed')
      room.receive({ type: 'buzz' }, redPhone.id)
      scheduler.advance(TIE_WINDOW_MS)
      room.markWrong(red.id)
      expect(buzzerStates(redPhone).at(-1)).toBe('lockedOut')
      expect(buzzerStates(bluePhone).at(-1)).toBe('armed')
      room.markCorrect()
      expect(buzzerStates(bluePhone).at(-1)).toBe('waiting')
    })
  })

  describe('response timer', () => {
    it('is broadcast and stopped', () => {
      const phone = joinedPhone()
      phone.clear()
      room.setResponseTimer(red.id, 10)
      room.setResponseTimer(undefined, 0)
      room.setResponseTimer(undefined, 0)
      expect(phone.messages).toEqual([
        { type: 'responseTimer', info: { teamId: red.id, remaining: 10, total: 10 } },
        { type: 'responseTimerStopped' },
      ])
    })

    it('gives a phone that claims mid-countdown the time left', () => {
      room.setResponseTimer(red.id, 10)
      scheduler.advance(4000)
      expect(phoneHolding(blue).messages).toContainEqual({
        type: 'responseTimer',
        info: { teamId: red.id, remaining: 6, total: 10 },
      })
    })
  })

  describe('Final wagers', () => {
    it('runs the wager flow', () => {
      const phone = phoneHolding(red)
      phone.clear()
      room.openWagering({ [red.id]: 1000, [blue.id]: 0 }, {})
      expect(phone.messages).toEqual([{ type: 'wagerInfo', info: { eligible: true, max: 1000 } }])
      room.receive({ type: 'submitWager', amount: 2000 }, phone.id)
      expect(phone.lastMessage).toEqual({ type: 'wagerRejected', reason: 'overMax' })
      room.receive({ type: 'submitWager', amount: 600 }, phone.id)
      expect(phone.lastMessage).toEqual({ type: 'wagerLocked', wager: 600 })
      room.receive({ type: 'submitWager', amount: 700 }, phone.id)
      expect(phone.lastMessage).toEqual({ type: 'wagerRejected', reason: 'locked' })
      room.setWager(red.id, 5000)
      expect(phone.lastMessage).toEqual({ type: 'wagerLocked', wager: 1000 })
      room.closeWagering()
      expect(phone.lastMessage).toEqual({ type: 'wagerClosed' })
      expect(stopAndCollectEvents().filter((event) => event.kind === 'wager')).toEqual([
        { kind: 'wager', submission: { teamId: red.id, amount: 600 } },
      ])
    })

    it('tells an ineligible team it cannot wager', () => {
      const phone = phoneHolding(blue)
      phone.clear()
      room.openWagering({ [red.id]: 1000, [blue.id]: -200 }, {})
      room.receive({ type: 'submitWager', amount: 0 }, phone.id)
      expect(phone.messages).toEqual([
        { type: 'wagerInfo', info: { eligible: false, max: 0 } },
        { type: 'wagerRejected', reason: 'notEligible' },
      ])
    })

    it('gives a phone that claims during wagering its wager screen', () => {
      room.openWagering({ [red.id]: 1000 }, { [red.id]: 300 })
      expect(phoneHolding(red).messages).toContainEqual({
        type: 'wagerInfo',
        info: { eligible: true, max: 1000, wager: 300 },
      })
    })
  })

  describe('Final answers', () => {
    it('runs the answer flow and never logs the answer', () => {
      const phone = phoneHolding(red)
      phone.clear()
      room.setAnswering('open', {})
      expect(phone.lastMessage).toEqual({
        type: 'answerInfo',
        info: { open: true, maxLength: FINAL_ANSWER_MAX_LENGTH },
      })
      room.receive({ type: 'submitAnswer', answer: '  What is Paris?\n' }, phone.id)
      expect(phone.lastMessage).toEqual({ type: 'answerSaved', answer: 'What is Paris?' })
      room.receive({ type: 'submitAnswer', answer: '   ' }, phone.id)
      expect(phone.lastMessage).toEqual({ type: 'answerRejected', reason: 'empty' })
      room.setAnswering('locked', { [red.id]: 'What is Paris?' })
      expect(phone.lastMessage).toEqual({
        type: 'answerInfo',
        info: { open: false, answer: 'What is Paris?', maxLength: FINAL_ANSWER_MAX_LENGTH },
      })
      room.receive({ type: 'submitAnswer', answer: 'What is Rome?' }, phone.id)
      expect(phone.lastMessage).toEqual({ type: 'answerRejected', reason: 'notOpen' })
      room.setAnswering('closed', {})
      expect(phone.lastMessage).toEqual({ type: 'answerClosed' })
      expect(stopAndCollectEvents().filter((event) => event.kind === 'answer')).toEqual([
        { kind: 'answer', submission: { teamId: red.id, answer: 'What is Paris?' } },
      ])
      expect(
        lines.some((line) => line.message.includes('Paris') || line.message.includes('Rome')),
      ).toBe(false)
      expect(lines.some((line) => line.message.includes('submitAnswer (length 17)'))).toBe(true)
    })

    it('sends nothing when closing answering that was never open', () => {
      const phone = phoneHolding(red)
      phone.clear()
      room.setAnswering('closed', {})
      expect(phone.messages).toEqual([])
    })
  })

  describe('page events', () => {
    it('logs known page events and drops unknown ones', () => {
      const phone = joinedPhone()
      room.receive({ type: 'uiEvent', event: 'pageHidden' }, phone.id)
      room.receive({ type: 'uiEvent', event: 'somethingElse' }, phone.id)
      const phoneLines = lines
        .filter((line) => line.message.startsWith('phone: '))
        .map((line) => line.message)
      expect(phoneLines.some((message) => message.endsWith(': page hidden'))).toBe(true)
      expect(phoneLines.some((message) => message.includes('somethingElse'))).toBe(false)
      expect(phone.messages).toEqual([joinAccepted()])
    })

    it('adds the phone time when the page sent one', () => {
      const phone = joinedPhone()
      room.receive({ type: 'uiEvent', event: 'pageVisible', at: 1_762_180_000_123 }, phone.id)
      expect(
        lines.some((line) =>
          line.message.endsWith('page visible (phone time 2025-11-03T14:26:40.123Z)'),
        ),
      ).toBe(true)
    })

    it('rate limits page events per phone', () => {
      const phone = joinedPhone()
      for (let i = 0; i < MAX_UI_EVENTS + 5; i++) {
        room.receive({ type: 'uiEvent', event: 'pageVisible' }, phone.id)
      }
      expect(lines.filter((line) => line.message.endsWith('page visible'))).toHaveLength(
        MAX_UI_EVENTS,
      )
    })

    it('logs the disconnect report sent with a join', () => {
      const phone = new FakeConnection()
      room.connect(phone)
      room.receive(
        {
          type: 'join',
          code: pin,
          version: PROTOCOL_VERSION,
          diag: { cause: 'watchdog', closeCode: 1006 },
        },
        phone.id,
      )
      expect(
        lines.some(
          (line) =>
            line.level === 'notice' && line.message.startsWith('Phone report (192.168.1.10 #'),
        ),
      ).toBe(true)
    })

    it('never logs the Game PIN', () => {
      joinedPhone()
      joinedPhone({ code: 'WRONG1' })
      expect(lines.some((line) => line.message.includes(pin))).toBe(false)
    })
  })

  describe('stop', () => {
    it('ends the session for joined phones and closes the rest', () => {
      room.start()
      const joined = phoneHolding(red)
      joined.clear()
      const waiting = new FakeConnection('192.168.1.11')
      room.connect(waiting)
      expect(room.stop()).toBe(2)
      expect(joined.sent).toEqual([{ message: { type: 'sessionEnded' }, closeAfterSending: true }])
      expect(waiting.messages).toEqual([])
      expect(waiting.closeReason).toEqual({ kind: 'serverStopped' })
      expect(scheduler.pendingCount()).toBe(0)
      expect(room.isConnected(joined.id)).toBe(false)
    })

    it('sends no events after it stops', () => {
      expect(stopAndCollectEvents()).toEqual([{ kind: 'claimedTeams', teamIds: new Set() }])
      room.updateTeams([red])
      expect(events).toHaveLength(1)
    })

    it('closes connections that arrive after it', () => {
      room.stop()
      const late = new FakeConnection()
      room.connect(late)
      expect(late.closeReason).toEqual({ kind: 'serverStopped' })
      expect(room.isConnected(late.id)).toBe(false)
    })

    it('reports a failure', () => {
      room.reportFailure('Port in use')
      expect(stopAndCollectEvents().at(-1)).toEqual({ kind: 'failed', description: 'Port in use' })
    })
  })
})
