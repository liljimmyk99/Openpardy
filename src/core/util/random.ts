/**
 * Picks a whole number in `0..<maxExclusive`, injected so core code never calls `Math.random`
 * itself. Main passes `crypto.randomInt`; tests pass `fixedRandom`.
 */
export type RandomInt = (maxExclusive: number) => number

/** Always returns `index` (clamped into range), so tests can make random picks predictable. */
export function fixedRandom(index = 0): RandomInt {
  return (maxExclusive) => Math.max(0, Math.min(index, maxExclusive - 1))
}
