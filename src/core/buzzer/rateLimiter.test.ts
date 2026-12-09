import { describe, expect, it } from 'vitest'
import { AttemptRateLimiter } from './rateLimiter'

const start = 1_000_000
const at = (seconds: number): number => start + seconds * 1000
const makeLimiter = (): AttemptRateLimiter => new AttemptRateLimiter(3, 10_000, 30_000)

describe('AttemptRateLimiter', () => {
  it('allows attempts up to the limit', () => {
    const limiter = makeLimiter()
    for (let i = 0; i < 3; i++) expect(limiter.record('a', at(i))).toBe(false)
    expect(limiter.isBlocked('a', at(3))).toBe(false)
  })

  it('blocks once the limit is exceeded', () => {
    const limiter = makeLimiter()
    for (let i = 0; i < 3; i++) limiter.record('a', at(i))
    expect(limiter.record('a', at(3))).toBe(true)
    expect(limiter.isBlocked('a', at(4))).toBe(true)
  })

  it('lifts the block after the lockout', () => {
    const limiter = makeLimiter()
    for (let i = 0; i < 4; i++) limiter.record('a', at(i))
    expect(limiter.isBlocked('a', at(20))).toBe(true)
    expect(limiter.isBlocked('a', at(34))).toBe(false)
    expect(limiter.record('a', at(34))).toBe(false)
  })

  it('lets old attempts fall out of the window', () => {
    const limiter = makeLimiter()
    for (let i = 0; i < 3; i++) limiter.record('a', at(i))
    expect(limiter.record('a', at(60))).toBe(false)
  })

  it('keeps keys independent', () => {
    const limiter = makeLimiter()
    for (let i = 0; i < 4; i++) limiter.record('a', at(i))
    expect(limiter.isBlocked('a', at(5))).toBe(true)
    expect(limiter.isBlocked('b', at(5))).toBe(false)
  })

  it('prunes expired entries without changing the outcome', () => {
    const limiter = makeLimiter()
    for (let i = 0; i < 4; i++) limiter.record('a', at(i))
    limiter.prune(at(40))
    expect(limiter.isBlocked('a', at(40))).toBe(false)
    expect(limiter.record('a', at(40))).toBe(false)
  })
})
