// The live log (Macpardy `LogCenter`): every line from every logger comes here. It keeps the
// newest 5,000 for the Logs window, hands each line to the run file, and pushes new lines to
// open Logs windows in batches (about ten a second at most) rather than one IPC per line.

import type { LogEntry } from '../../core/logging/logEntry'
import type { StoredLogEntry } from '../../core/logging/logLine'
import { RingBuffer } from '../../core/logging/ringBuffer'
import type { IdGenerator } from '../../core/util/ids'
import type { Cancellable, Scheduler } from '../../core/util/scheduler'
import type { LogsUpdate } from '../../shared/ipc'

export const LOG_CENTER_CAPACITY = 5_000
export const LOG_PUSH_DELAY_MS = 100

export interface LogCenterOptions {
  readonly newId: IdGenerator
  readonly scheduler: Scheduler
  /** Where lines are kept on disk (the run file). */
  readonly persist?: (entries: readonly StoredLogEntry[]) => void
  readonly capacity?: number
}

type Listener = (update: LogsUpdate) => void

export class LogCenter {
  readonly #buffer: RingBuffer<StoredLogEntry>
  readonly #options: LogCenterOptions
  readonly #listeners = new Set<Listener>()
  #unsent: StoredLogEntry[] = []
  #timer: Cancellable | undefined

  constructor(options: LogCenterOptions) {
    this.#options = options
    this.#buffer = new RingBuffer(options.capacity ?? LOG_CENTER_CAPACITY)
  }

  /** The kept lines, oldest first. */
  get entries(): StoredLogEntry[] {
    return this.#buffer.elements
  }

  submit(entry: LogEntry): void {
    const stored: StoredLogEntry = { ...entry, id: this.#options.newId() }
    this.#buffer.append(stored)
    this.#options.persist?.([stored])
    if (this.#listeners.size === 0) return
    this.#unsent.push(stored)
    this.#timer ??= this.#options.scheduler.schedule(LOG_PUSH_DELAY_MS, () => {
      this.#timer = undefined
      this.#push()
    })
  }

  /** Calls `listener` with every kept line now, then with each batch of new ones. */
  subscribe(listener: Listener): () => void {
    // Lines waiting for the next batch are already in the snapshot: send them to the others now.
    this.#push()
    this.#listeners.add(listener)
    listener({ type: 'snapshot', lines: this.entries })
    return () => {
      this.#listeners.delete(listener)
      if (this.#listeners.size === 0) {
        this.#timer?.cancel()
        this.#timer = undefined
        this.#unsent = []
      }
    }
  }

  #push(): void {
    this.#timer?.cancel()
    this.#timer = undefined
    if (this.#unsent.length === 0) return
    const lines = this.#unsent
    this.#unsent = []
    for (const listener of this.#listeners) listener({ type: 'append', lines })
  }
}
