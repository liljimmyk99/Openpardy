import { describe, expect, it } from 'vitest'
import { isSupportedVersion, MAX_DEVICE_ID_LENGTH, PROTOCOL_VERSION } from './constants'
import { generateJoinCode, JOIN_CODE_ALPHABET } from './joinCode'
import {
  decodeClientMessage,
  JOIN_REJECT_MESSAGES,
  phoneUIEventDescription,
  serverMessageJson,
  type ClientMessage,
  type JoinRejectReason,
} from './messages'
import { REPORT_MAX_DURATION_MS } from './phoneReport'

const TEAM_ID = '6F1C2A3B-4D5E-4F60-8A9B-0C1D2E3F4A5B'

function join(json: string): Extract<ClientMessage, { type: 'join' }> {
  const message = decodeClientMessage(json)
  if (message.type !== 'join') throw new Error('expected join')
  return message
}

describe('join codes', () => {
  it('are 6 characters from the unambiguous alphabet', () => {
    let seed = 0
    const random = (max: number): number => seed++ % max
    for (let i = 0; i < 200; i++) {
      const code = generateJoinCode(random)
      expect(code).toHaveLength(6)
      expect(code).toMatch(new RegExp(`^[${JOIN_CODE_ALPHABET}]{6}$`))
    }
  })
})

describe('decodeClientMessage', () => {
  it('decodes a join', () => {
    expect(decodeClientMessage('{"type":"join","version":1,"code":"AB3XYZ"}')).toEqual({
      type: 'join',
      code: 'AB3XYZ',
      version: 1,
    })
  })

  it('keeps a usable device id', () => {
    expect(join('{"type":"join","version":9,"code":"AB3XYZ","device":"3f9a0c-B21"}').device).toBe(
      '3f9a0c-B21',
    )
  })

  it('still decodes a join with an unusable device id, without one', () => {
    const tooLong = 'a'.repeat(MAX_DEVICE_ID_LENGTH + 1)
    for (const garbage of [
      '""',
      '"has space"',
      '"<script>"',
      `"${tooLong}"`,
      '42',
      'null',
      '{}',
      '"é1"',
    ]) {
      const message = join(`{"type":"join","version":9,"code":"AB3XYZ","device":${garbage}}`)
      expect(message.device, garbage).toBeUndefined()
    }
  })

  it('decodes a valid disconnect report', () => {
    const message = join(
      '{"type":"join","version":8,"code":"AB3XYZ","diag":{"cause":"watchdog","connectedMs":720000,"hiddenMs":38000,"hiddenAtLoss":false,"secondsSince":41,"closeCode":1006,"closeReason":"bye"}}',
    )
    expect(message.code).toBe('AB3XYZ')
    expect(message.version).toBe(8)
    expect(message.diag).toEqual({
      cause: 'watchdog',
      closeCode: 1006,
      closeReason: 'bye',
      connectedMs: 720_000,
      hiddenMs: 38_000,
      hiddenAtLoss: false,
      secondsSince: 41,
    })
  })

  it('has no report when the join sent none', () => {
    expect(join('{"type":"join","version":8,"code":"AB3XYZ"}').diag).toBeUndefined()
  })

  it('still decodes a join with a garbage report', () => {
    for (const garbage of [
      '"watchdog"',
      '42',
      '[1,2]',
      'null',
      '{}',
      '{"cause":7,"connectedMs":"long"}',
    ]) {
      const message = join(`{"type":"join","version":8,"code":"AB3XYZ","diag":${garbage}}`)
      expect(message.code, garbage).toBe('AB3XYZ')
      expect(message.diag, garbage).toBeUndefined()
    }
  })

  it('clamps numbers, truncates strings and drops an unknown cause in the report', () => {
    const longReason = 'x'.repeat(500)
    const diag = join(
      `{"type":"join","version":8,"code":"AB3XYZ","diag":{"cause":"aliens","connectedMs":-5,"hiddenMs":1e30,"secondsSince":12.7,"closeCode":99999,"closeReason":"${longReason}","hiddenAtLoss":"yes"}}`,
    ).diag
    expect(diag?.cause).toBeUndefined()
    expect(diag?.connectedMs).toBe(0)
    expect(diag?.hiddenMs).toBe(REPORT_MAX_DURATION_MS)
    expect(diag?.secondsSince).toBe(12)
    expect(diag?.closeCode).toBe(4999)
    expect(diag?.closeReason).toHaveLength(64)
    expect(diag?.hiddenAtLoss).toBeUndefined()
  })

  it('rejects a join without a version, or with a fractional one', () => {
    expect(() => decodeClientMessage('{"type":"join","code":"AB3XYZ"}')).toThrow()
    expect(() => decodeClientMessage('{"type":"join","code":"AB3XYZ","version":9.5}')).toThrow()
  })

  it('decodes pong and buzz, and throws on an unknown type or bad JSON', () => {
    expect(decodeClientMessage('{"type":"pong"}')).toEqual({ type: 'pong' })
    expect(decodeClientMessage('{"type":"buzz"}')).toEqual({ type: 'buzz' })
    expect(() => decodeClientMessage('{"type":"nope"}')).toThrow()
    expect(() => decodeClientMessage('not json')).toThrow()
    expect(() => decodeClientMessage('[]')).toThrow()
  })

  it('decodes a claim, uppercasing the team id', () => {
    expect(decodeClientMessage(`{"type":"claim","teamID":"${TEAM_ID.toLowerCase()}"}`)).toEqual({
      type: 'claim',
      teamId: TEAM_ID,
    })
  })

  it('rejects a claim with a bad team id', () => {
    expect(() => decodeClientMessage('{"type":"claim","teamID":"nope"}')).toThrow()
  })

  it('decodes a page event, with or without a usable time', () => {
    expect(
      decodeClientMessage('{"type":"uiEvent","event":"pageHidden","at":1762180000123}'),
    ).toEqual({ type: 'uiEvent', event: 'pageHidden', at: 1_762_180_000_123 })
    expect(phoneUIEventDescription('pageHidden')).toBe('page hidden')
    expect(decodeClientMessage('{"type":"uiEvent","event":"reconnecting","at":"soon"}')).toEqual({
      type: 'uiEvent',
      event: 'reconnecting',
    })
  })

  it('does not treat an unknown page event as a phone event', () => {
    expect(phoneUIEventDescription('rm -rf')).toBeUndefined()
    expect(phoneUIEventDescription('constructor')).toBeUndefined()
  })

  it('rejects a page event without an event', () => {
    expect(() => decodeClientMessage('{"type":"uiEvent"}')).toThrow()
  })

  it('decodes an answer, and rejects one without an answer', () => {
    expect(decodeClientMessage('{"type":"submitAnswer","answer":"What is Paris?"}')).toEqual({
      type: 'submitAnswer',
      answer: 'What is Paris?',
    })
    expect(() => decodeClientMessage('{"type":"submitAnswer"}')).toThrow()
  })
})

describe('serverMessageJson', () => {
  it('encodes the buzzer state', () => {
    expect(serverMessageJson({ type: 'buzzerState', state: 'lockedOut' })).toEqual({
      type: 'buzzerState',
      payload: { state: 'lockedOut' },
    })
  })

  it('encodes joinAccepted with the teams and protocol version', () => {
    expect(
      serverMessageJson({
        type: 'joinAccepted',
        teams: [{ id: TEAM_ID, name: 'A', color: 'blue', claimed: true }],
      }),
    ).toEqual({
      type: 'joinAccepted',
      payload: { teams: [{ id: TEAM_ID, name: 'A', color: 'blue', claimed: true }], version: 10 },
    })
  })

  it('encodes claimRejected and removed', () => {
    expect(serverMessageJson({ type: 'claimRejected', reason: 'taken' })).toEqual({
      type: 'claimRejected',
      payload: { reason: 'taken' },
    })
    expect(serverMessageJson({ type: 'removed' })).toEqual({ type: 'removed' })
  })

  it('encodes the response timer to tenths', () => {
    expect(
      serverMessageJson({
        type: 'responseTimer',
        info: { teamId: TEAM_ID, remaining: 3.2499, total: 5 },
      }),
    ).toEqual({ type: 'responseTimer', payload: { teamID: TEAM_ID, remaining: 3.2, total: 5 } })
    expect(serverMessageJson({ type: 'responseTimerStopped' })).toEqual({
      type: 'responseTimerStopped',
    })
  })

  it('is protocol version 10, accepting pages from version 9', () => {
    expect(PROTOCOL_VERSION).toBe(10)
    expect(isSupportedVersion(8)).toBe(false)
    expect(isSupportedVersion(9)).toBe(true)
    expect(isSupportedVersion(10)).toBe(true)
    expect(isSupportedVersion(11)).toBe(false)
  })

  it('encodes joinRejected with its code and reason', () => {
    const expected: Record<JoinRejectReason, string> = {
      invalidCode: 'Invalid join code',
      rateLimited: 'Too many attempts. Try again shortly.',
      unsupportedVersion: 'Unsupported protocol version',
      roomFull: 'This game is full',
    }
    expect(Object.keys(expected)).toHaveLength(Object.keys(JOIN_REJECT_MESSAGES).length)
    for (const [code, reason] of Object.entries(expected)) {
      expect(serverMessageJson({ type: 'joinRejected', reason: code as JoinRejectReason })).toEqual(
        { type: 'joinRejected', payload: { reason, code } },
      )
    }
  })

  it('sends sessionEnded without a payload', () => {
    expect(serverMessageJson({ type: 'sessionEnded' })).toEqual({ type: 'sessionEnded' })
  })

  it('encodes the answer messages, leaving out a missing answer', () => {
    expect(
      serverMessageJson({
        type: 'answerInfo',
        info: { open: true, answer: 'Paris', maxLength: 200 },
      }),
    ).toEqual({ type: 'answerInfo', payload: { open: true, maxLength: 200, answer: 'Paris' } })
    expect(
      serverMessageJson({ type: 'answerInfo', info: { open: false, maxLength: 200 } }),
    ).toEqual({ type: 'answerInfo', payload: { open: false, maxLength: 200 } })
    expect(serverMessageJson({ type: 'answerSaved', answer: 'Paris' })).toEqual({
      type: 'answerSaved',
      payload: { answer: 'Paris' },
    })
    expect(serverMessageJson({ type: 'answerRejected', reason: 'tooLong' })).toEqual({
      type: 'answerRejected',
      payload: { reason: 'tooLong' },
    })
    expect(serverMessageJson({ type: 'answerClosed' })).toEqual({ type: 'answerClosed' })
  })
})
