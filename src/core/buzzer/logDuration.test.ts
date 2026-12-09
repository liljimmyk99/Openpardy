// Port of BuzzerCore LogDurationTests (seconds in Swift, milliseconds here).
import { describe, expect, it } from 'vitest'
import { formatDuration, formatSeconds } from './logDuration'

describe('logDuration', () => {
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0s')
    expect(formatDuration(41_000)).toBe('41s')
    expect(formatDuration(720_000)).toBe('12m')
    expect(formatDuration(723_000)).toBe('12m 3s')
    expect(formatDuration(3_900_000)).toBe('1h 5m')
    expect(formatDuration(7_200_000)).toBe('2h')
    expect(formatSeconds(6_140)).toBe('6.1s')
    expect(formatSeconds(90_000)).toBe('1m 30s')
  })
})
