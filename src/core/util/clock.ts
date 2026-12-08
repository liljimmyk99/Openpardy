/**
 * Wall-clock time in epoch milliseconds, injected so core code never reads the system clock
 * itself. Main passes `systemClock` (src/main/util/systemClock.ts); tests pass `fixedClock()`.
 */
export interface Clock {
  now(): number
}

export interface FixedClock extends Clock {
  /** Moves the clock forward by `ms` (negative values move it back). */
  advance(ms: number): void
  /** Sets the clock to `ms` since the epoch. */
  set(ms: number): void
}

/** A clock that only moves when told to. For tests and deterministic replays. */
export function fixedClock(startMs = 0): FixedClock {
  let current = startMs
  return {
    now: () => current,
    advance: (ms) => {
      current += ms
    },
    set: (ms) => {
      current = ms
    },
  }
}
