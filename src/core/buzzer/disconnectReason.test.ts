import { describe, expect, it } from 'vitest'
import { describeCloseCode } from './closeCode'
import { describeDisconnect, disconnectLogLevel, type DisconnectReason } from './disconnectReason'
import { formatDuration, formatSeconds } from './logDuration'

describe('describeDisconnect', () => {
  it('gives every reason a distinct description', () => {
    const reasons: DisconnectReason[] = [
      { kind: 'phoneClosed', code: 1001 },
      { kind: 'phoneClosed' },
      { kind: 'connectionEnded' },
      { kind: 'networkError', detail: 'Connection reset by peer (ECONNRESET)' },
      { kind: 'heartbeatTimeout', sinceLastPongMs: 6100 },
      { kind: 'neverJoined', afterMs: 5400 },
      { kind: 'invalidFrame' },
      { kind: 'oversizedMessage' },
      { kind: 'joinRejected', reason: 'invalidCode' },
      { kind: 'removedByHost' },
      { kind: 'serverStopped' },
      { kind: 'replacedByNewConnection' },
      { kind: 'serverBusy' },
    ]
    const descriptions = reasons.map(describeDisconnect)
    expect(new Set(descriptions).size).toBe(reasons.length)
    expect(descriptions.every((text) => text !== '')).toBe(true)
  })

  it('carries the details of each reason', () => {
    expect(describeDisconnect({ kind: 'phoneClosed', code: 1001 })).toBe(
      'phone closed the connection (1001 going away: tab closed, reloaded or navigated away)',
    )
    expect(
      describeDisconnect({ kind: 'heartbeatTimeout', sinceLastPongMs: 6140 }).startsWith(
        'no pong for 6.1s',
      ),
    ).toBe(true)
    expect(describeDisconnect({ kind: 'networkError', detail: 'boom' })).toBe('network error: boom')
    expect(describeDisconnect({ kind: 'joinRejected', reason: 'rateLimited' })).toBe(
      'join rejected (rateLimited)',
    )
    expect(describeDisconnect({ kind: 'removedByHost' })).toBe('removed by the host')
    expect(describeDisconnect({ kind: 'serverStopped' })).toBe('the buzzer server stopped')
    expect(describeDisconnect({ kind: 'oversizedMessage' })).toBe(
      'sent a message larger than 64 KB',
    )
  })

  it('logs expected endings as info and problems as warnings', () => {
    expect(disconnectLogLevel({ kind: 'removedByHost' })).toBe('info')
    expect(disconnectLogLevel({ kind: 'serverStopped' })).toBe('info')
    expect(disconnectLogLevel({ kind: 'replacedByNewConnection' })).toBe('info')
    expect(disconnectLogLevel({ kind: 'phoneClosed', code: 1001 })).toBe('info')
    expect(disconnectLogLevel({ kind: 'phoneClosed' })).toBe('warning')
    expect(disconnectLogLevel({ kind: 'heartbeatTimeout', sinceLastPongMs: 6000 })).toBe('warning')
    expect(disconnectLogLevel({ kind: 'networkError', detail: 'x' })).toBe('warning')
  })
})

describe('describeCloseCode', () => {
  it('describes known, unknown and missing codes', () => {
    expect(describeCloseCode(undefined)).toBe('no status code')
    expect(describeCloseCode(1001)).toBe('1001 going away: tab closed, reloaded or navigated away')
    expect(describeCloseCode(4321)).toBe('code 4321')
  })
})

describe('log durations', () => {
  it('formats durations like the server', () => {
    expect(formatDuration(0)).toBe('0s')
    expect(formatDuration(41_000)).toBe('41s')
    expect(formatDuration(720_000)).toBe('12m')
    expect(formatDuration(723_000)).toBe('12m 3s')
    expect(formatDuration(3_900_000)).toBe('1h 5m')
    expect(formatDuration(7_200_000)).toBe('2h')
    expect(formatSeconds(6140)).toBe('6.1s')
    expect(formatSeconds(90_000)).toBe('1m 30s')
  })
})
