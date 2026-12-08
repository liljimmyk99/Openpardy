// Port of the ResponseCountdown cases of Macpardy's ResponseTimerTests.
import { describe, expect, it } from 'vitest'
import { isResponseExpired, makeResponseCountdown } from './responseCountdown'

describe('ResponseCountdown', () => {
  it('rounds up to whole seconds', () => {
    const left = (remaining: number) => makeResponseCountdown('A', remaining, 5).secondsLeft
    expect(left(5)).toBe(5)
    expect(left(4.9)).toBe(5)
    expect(left(0.1)).toBe(1)
    expect(left(0)).toBe(0)
    expect(left(-0.1)).toBe(0)
    expect(isResponseExpired(makeResponseCountdown('A', 0, 5))).toBe(true)
    expect(makeResponseCountdown('A', 3, 5).totalSeconds).toBe(5)
  })

  it('ignores float drift from tenth steps', () => {
    // 5 - 0.1 × 10 in floating point is slightly above 4.
    let remaining = 5
    for (let step = 0; step < 10; step++) remaining -= 0.1
    expect(makeResponseCountdown('A', remaining, 5).secondsLeft).toBe(4)
  })
})
