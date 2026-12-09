// Picks the winner among buzzes received inside the tie window (BuzzerCore `BuzzTieResolver`).

import type { RandomInt } from '../util/random'

/** One buzz as the server received it. */
export interface Buzz {
  readonly teamId: string
  /** Epoch milliseconds. */
  readonly receivedAt: number
  readonly score: number
}

/**
 * The lowest score wins; teams with equal scores are picked at random. `randomIndex` gets the
 * number of tied teams and returns an index into them.
 */
export function tieWinner(buzzes: readonly Buzz[], randomIndex: RandomInt): Buzz | undefined {
  if (buzzes.length === 0) return undefined
  const lowest = Math.min(...buzzes.map((buzz) => buzz.score))
  const tied = buzzes.filter((buzz) => buzz.score === lowest)
  return tied[randomIndex(tied.length)]
}
