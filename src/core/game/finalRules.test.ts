import { describe, expect, it } from 'vitest'
import { isFinalEligible, maxFinalWager } from './finalRules'
import { team } from './testing'

describe('final rules', () => {
  it('includes only teams above zero', () => {
    expect(isFinalEligible(team('A', 100))).toBe(true)
    expect(isFinalEligible(team('B', 0))).toBe(false)
    expect(isFinalEligible(team('C', -200))).toBe(false)
  })

  it('caps the wager at the score, never below zero', () => {
    expect(maxFinalWager(team('A', 1500))).toBe(1500)
    expect(maxFinalWager(team('B', -100))).toBe(0)
  })
})
