import { describe, expect, it } from 'vitest'
import { fixedRandom } from '../util/random'
import { tieWinner, type Buzz } from './tieResolver'

let next = 0
function buzz(score: number): Buzz {
  return { teamId: `TEAM-${next++}`, receivedAt: 0, score }
}

describe('tieWinner', () => {
  it('has no winner without buzzes', () => {
    expect(tieWinner([], fixedRandom())).toBeUndefined()
  })

  it('gives a single buzz the win', () => {
    const only = buzz(500)
    expect(tieWinner([only], fixedRandom())).toBe(only)
  })

  it('gives the win to the lowest score', () => {
    const low = buzz(-200)
    expect(tieWinner([buzz(400), low, buzz(0)], fixedRandom())).toBe(low)
  })

  it('breaks equal scores with the injected randomness', () => {
    const first = buzz(100)
    const second = buzz(100)
    const loser = buzz(900)
    const buzzes = [first, loser, second]
    expect(tieWinner(buzzes, () => 0)).toBe(first)
    expect(tieWinner(buzzes, (count) => count - 1)).toBe(second)
  })
})
