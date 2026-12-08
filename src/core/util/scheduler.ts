import { fixedClock, type FixedClock } from './clock'

/** Work that was scheduled and can still be called off. */
export interface Cancellable {
  cancel(): void
}

/**
 * Runs work after a delay, injected so core code never calls `setTimeout` itself. Main passes
 * `systemScheduler` (src/main/util/systemScheduler.ts); tests pass a `TestScheduler`.
 */
export interface Scheduler {
  schedule(delayMs: number, work: () => void): Cancellable
}

/** A scheduler driven by a `FixedClock`: work runs only when the test advances time. */
export interface TestScheduler extends Scheduler {
  readonly clock: FixedClock
  /** Moves the clock forward by `ms`, running due work in time order on the way. */
  advance(ms: number): void
  /** Work scheduled and not yet run or cancelled. */
  pendingCount(): number
}

interface Pending {
  readonly dueAt: number
  readonly order: number
  readonly work: () => void
  cancelled: boolean
}

export function testScheduler(clock: FixedClock = fixedClock()): TestScheduler {
  let pending: Pending[] = []
  let nextOrder = 0

  const nextDue = (until: number): Pending | undefined =>
    pending
      .filter((item) => !item.cancelled && item.dueAt <= until)
      .sort((a, b) => a.dueAt - b.dueAt || a.order - b.order)[0]

  return {
    clock,
    schedule(delayMs, work) {
      const item: Pending = {
        dueAt: clock.now() + Math.max(0, delayMs),
        order: nextOrder++,
        work,
        cancelled: false,
      }
      pending.push(item)
      return {
        cancel: () => {
          item.cancelled = true
        },
      }
    },
    advance(ms) {
      const target = clock.now() + ms
      for (let item = nextDue(target); item; item = nextDue(target)) {
        item.cancelled = true
        clock.set(Math.max(clock.now(), item.dueAt))
        item.work()
      }
      pending = pending.filter((item) => !item.cancelled)
      clock.set(target)
    },
    pendingCount: () => pending.filter((item) => !item.cancelled).length,
  }
}
