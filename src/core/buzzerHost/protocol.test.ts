// Port of BuzzerHostProtocol HostProtocolTests: every message round-trips, and the wire shape
// the docs describe holds.
import { describe, expect, it } from 'vitest'
import type { BuzzerRoomEvent } from '../buzzer/room/BuzzerRoomEvent'
import {
  decodeHostCommand,
  describeHostCommand,
  encodeHostCommand,
  makeHello,
  type HostCommand,
} from './commands'
import { HOST_PROTOCOL_VERSION, isSupportedHostVersion } from './constants'
import {
  decodeHostEvent,
  describeHostEvent,
  encodeHostEvent,
  HOST_ERROR_CODES,
  hostEventFromRoomEvent,
  isFatalHostError,
  roomEventFromHostEvent,
  type HostEvent,
} from './events'

const teamA = '6F9619FF-8B86-D011-B42D-00C04FC964FF'
const teamB = '0A1B2C3D-4E5F-4071-8899-AABBCCDDEEFF'

const roundTripCommand = (command: HostCommand) => {
  expect(decodeHostCommand(encodeHostCommand(command))).toEqual(command)
}
const roundTripEvent = (event: HostEvent) => {
  expect(decodeHostEvent(encodeHostEvent(event))).toEqual(event)
}
const json = (text: string) => JSON.parse(text) as Record<string, unknown>

describe('host protocol', () => {
  it('round-trips every command', () => {
    const commands: HostCommand[] = [
      {
        type: 'hello',
        hello: { token: 'secret', version: 1, resumeToken: 'r', client: 'openpardy/0.6.0' },
      },
      { type: 'hello', hello: { token: 'secret', version: 1 } },
      { type: 'pong' },
      { type: 'closeRoom' },
      {
        type: 'updateTeams',
        teams: [{ id: teamA, name: 'Red', color: '#FF0000', claimed: false }],
      },
      { type: 'updateScores', scores: { [teamA]: 400, [teamB]: -200 } },
      { type: 'setBuzzerMode', mode: 'armed' },
      { type: 'setBuzzerMode', mode: 'disabled' },
      { type: 'setBuzzerMode', mode: 'unavailable' },
      { type: 'markWrong', teamId: teamA },
      { type: 'markCorrect' },
      { type: 'setResponseTimer', teamId: teamA, seconds: 5 },
      { type: 'setResponseTimer', teamId: undefined, seconds: 0 },
      { type: 'openWagering', limits: { [teamA]: 1000 }, wagers: { [teamB]: 200 } },
      { type: 'closeWagering' },
      { type: 'setWager', teamId: teamA, amount: 300 },
      { type: 'setWager', teamId: teamA, amount: undefined },
      { type: 'setAnswering', window: 'open', answers: { [teamA]: 'What is Swift?' } },
      { type: 'setAnswering', window: 'locked', answers: {} },
      { type: 'setAnswering', window: 'closed', answers: {} },
      { type: 'removePhone', teamId: teamB },
      { type: 'broadcastPhase', phase: 'board' },
    ]
    for (const command of commands) roundTripCommand(command)
  })

  it('round-trips every event', () => {
    const events: HostEvent[] = [
      {
        type: 'roomOpened',
        opened: {
          code: 'ABC234',
          resumeToken: 't',
          resumed: false,
          gracePeriod: 45,
          hostProtocolVersion: 1,
          publicURL: 'https://x.duckdns.org',
        },
      },
      { type: 'roomClosed', reason: 'hostClosed' },
      {
        type: 'error',
        error: { code: 'unsupportedVersion', message: 'no', minimumVersion: 1, maximumVersion: 1 },
      },
      { type: 'error', error: { code: 'badToken', message: 'bad' } },
      { type: 'ping' },
      { type: 'claimedTeams', teamIds: new Set([teamA, teamB]) },
      { type: 'claimedTeams', teamIds: new Set() },
      { type: 'firstBuzz', teamId: teamA },
      { type: 'firstBuzz', teamId: undefined },
      { type: 'wager', submission: { teamId: teamA, amount: 500 } },
      { type: 'answer', submission: { teamId: teamB, answer: 'Who is Ada?' } },
      { type: 'connectedCount', count: 3 },
    ]
    for (const event of events) roundTripEvent(event)
  })

  it('writes hello with the token, version and resume token', () => {
    const message = json(encodeHostCommand(makeHello('secret', { resumeToken: 'r' })))
    expect(message['type']).toBe('hello')
    expect(message['payload']).toEqual({
      token: 'secret',
      version: HOST_PROTOCOL_VERSION,
      resumeToken: 'r',
    })
  })

  it('keys maps by the team UUID string', () => {
    const message = json(encodeHostCommand({ type: 'updateScores', scores: { [teamA]: 400 } }))
    expect(message['payload']).toEqual({ scores: { [teamA]: 400 } })
  })

  it('leaves out the payload of a command without one', () => {
    expect(Object.keys(json(encodeHostCommand({ type: 'markCorrect' })))).toEqual(['type'])
  })

  it('does not decode unknown types or bad map keys', () => {
    expect(decodeHostCommand('{"type":"launchRockets"}')).toBeUndefined()
    expect(
      decodeHostCommand('{"type":"updateScores","payload":{"scores":{"nope":1}}}'),
    ).toBeUndefined()
    expect(decodeHostCommand('{"type":"setBuzzerMode","payload":{"mode":"party"}}')).toBeUndefined()
    expect(decodeHostEvent('{"type":"launchRockets"}')).toBeUndefined()
    expect(decodeHostEvent('not json')).toBeUndefined()
  })

  it('reads lowercase team ids from the server as uppercase', () => {
    expect(
      decodeHostEvent(`{"type":"firstBuzz","payload":{"teamID":"${teamA.toLowerCase()}"}}`),
    ).toEqual({ type: 'firstBuzz', teamId: teamA })
  })

  it('maps room events both ways', () => {
    const events: BuzzerRoomEvent[] = [
      { kind: 'claimedTeams', teamIds: new Set([teamA]) },
      { kind: 'firstBuzz', teamId: undefined },
      { kind: 'firstBuzz', teamId: teamB },
      { kind: 'wager', submission: { teamId: teamA, amount: 1 } },
      { kind: 'answer', submission: { teamId: teamA, answer: 'x' } },
      { kind: 'connectedCount', count: 2 },
    ]
    for (const event of events) {
      const hostEvent = hostEventFromRoomEvent(event)
      expect(hostEvent && roomEventFromHostEvent(hostEvent)).toEqual(event)
    }
    expect(hostEventFromRoomEvent({ kind: 'failed', description: 'listener died' })).toBeUndefined()
  })

  it('never puts secrets or answers in log descriptions', () => {
    const hello = makeHello('super-secret-token', { resumeToken: 'resume-secret' })
    expect(describeHostCommand(hello)).not.toContain('secret')
    const answering: HostCommand = {
      type: 'setAnswering',
      window: 'open',
      answers: { [teamA]: 'What is Swift?' },
    }
    expect(describeHostCommand(answering)).not.toContain('Swift')
    const answer: HostEvent = {
      type: 'answer',
      submission: { teamId: teamA, answer: 'What is Swift?' },
    }
    expect(describeHostEvent(answer)).not.toContain('Swift')
    const opened: HostEvent = {
      type: 'roomOpened',
      opened: {
        code: 'ABC234',
        resumeToken: 'resume-secret',
        resumed: true,
        gracePeriod: 45,
        hostProtocolVersion: 1,
      },
    }
    expect(describeHostEvent(opened)).not.toContain('secret')
  })

  it('supports only its own version range', () => {
    expect(isSupportedHostVersion(HOST_PROTOCOL_VERSION)).toBe(true)
    expect(isSupportedHostVersion(HOST_PROTOCOL_VERSION + 1)).toBe(false)
    expect(isSupportedHostVersion(0)).toBe(false)
  })

  it('treats only badMessage as not fatal', () => {
    expect(HOST_ERROR_CODES.filter((code) => !isFatalHostError(code))).toEqual(['badMessage'])
  })
})
