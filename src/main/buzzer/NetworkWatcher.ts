// Logs changes to the computer's own network while the built-in server runs (Macpardy's
// `NWPathMonitor` in `EmbeddedBuzzerBackend`). A Wi-Fi blip on the host drops every phone at
// once; this line makes that obvious in the Logs. Node has no path monitor, so it polls.

import { describeNetwork, type LocalAddress } from '../../core/buzzer/preferredAddress'
import type { Logger } from '../../core/logging/logger'
import type { Cancellable, Scheduler } from '../../core/util/scheduler'

export const NETWORK_POLL_MS = 5000

export class NetworkWatcher {
  #timer: Cancellable | undefined
  #last: string | undefined

  constructor(
    private readonly deps: {
      readonly addresses: () => readonly LocalAddress[]
      readonly scheduler: Scheduler
      readonly logger: Logger
    },
  ) {}

  start(): void {
    this.stop()
    this.#check()
  }

  stop(): void {
    this.#timer?.cancel()
    this.#timer = undefined
    this.#last = undefined
  }

  #check(): void {
    const description = describeNetwork(this.deps.addresses())
    if (description !== this.#last) {
      if (this.#last === undefined) this.deps.logger.info(`Network: ${description}`)
      else this.deps.logger.warning(`Network changed: ${this.#last} → ${description}`)
      this.#last = description
    }
    this.#timer = this.deps.scheduler.schedule(NETWORK_POLL_MS, () => {
      this.#check()
    })
  }
}
