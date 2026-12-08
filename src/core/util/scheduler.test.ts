import { describe, expect, it } from 'vitest'
import { fixedClock } from './clock'
import { testScheduler } from './scheduler'

describe('testScheduler', () => {
  it('runs nothing until time is advanced', () => {
    const scheduler = testScheduler()
    let ran = false
    scheduler.schedule(100, () => (ran = true))
    expect(ran).toBe(false)
    scheduler.advance(99)
    expect(ran).toBe(false)
    scheduler.advance(1)
    expect(ran).toBe(true)
    expect(scheduler.pendingCount()).toBe(0)
  })

  it('runs due work in time order with the clock at its due time', () => {
    const scheduler = testScheduler(fixedClock(1_000))
    const seen: string[] = []
    scheduler.schedule(300, () => seen.push(`b@${scheduler.clock.now()}`))
    scheduler.schedule(100, () => seen.push(`a@${scheduler.clock.now()}`))
    scheduler.schedule(300, () => seen.push(`c@${scheduler.clock.now()}`))
    scheduler.advance(500)
    expect(seen).toEqual(['a@1100', 'b@1300', 'c@1300'])
    expect(scheduler.clock.now()).toBe(1_500)
  })

  it('runs work scheduled by other work when it falls due in the same advance', () => {
    const scheduler = testScheduler()
    const seen: number[] = []
    scheduler.schedule(10, () => {
      seen.push(scheduler.clock.now())
      scheduler.schedule(10, () => seen.push(scheduler.clock.now()))
    })
    scheduler.advance(25)
    expect(seen).toEqual([10, 20])
  })

  it('skips cancelled work', () => {
    const scheduler = testScheduler()
    let ran = false
    scheduler.schedule(10, () => (ran = true)).cancel()
    scheduler.advance(20)
    expect(ran).toBe(false)
    expect(scheduler.pendingCount()).toBe(0)
  })
})
