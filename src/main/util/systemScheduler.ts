import type { Scheduler } from '../../core/util/scheduler'

/** The real timer queue, for main-process code that hands a `Scheduler` to core. */
export const systemScheduler: Scheduler = {
  schedule(delayMs, work) {
    const handle = setTimeout(work, Math.max(0, delayMs))
    return {
      cancel: () => {
        clearTimeout(handle)
      },
    }
  },
}
