import { describe, expect, it } from 'vitest'
import { fixedClock } from './clock'

describe('fixedClock', () => {
  it('starts at zero by default', () => {
    expect(fixedClock().now()).toBe(0)
  })

  it('starts at the given time', () => {
    expect(fixedClock(1_700_000_000_000).now()).toBe(1_700_000_000_000)
  })

  it('does not move on its own', () => {
    const clock = fixedClock(42)
    expect(clock.now()).toBe(42)
    expect(clock.now()).toBe(42)
  })

  it('advances and sets', () => {
    const clock = fixedClock(1_000)
    clock.advance(250)
    expect(clock.now()).toBe(1_250)
    clock.advance(-50)
    expect(clock.now()).toBe(1_200)
    clock.set(5)
    expect(clock.now()).toBe(5)
  })
})
