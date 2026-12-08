import type { Clock } from '../../core/util/clock'

/** The real wall clock, for main-process code that hands a `Clock` to core. */
export const systemClock: Clock = {
  now: () => Date.now(),
}
