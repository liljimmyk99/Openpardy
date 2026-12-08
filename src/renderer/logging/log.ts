// Renderer logging (AGENTS.md › Logging): the same `Logger` as main, with lines forwarded over
// IPC to `AppLogger` in main, which stamps nothing new and writes them with everything else.
import type { LogCategory } from '../../core/logging/logEntry'
import { createLogger, type LogSink, type Logger } from '../../core/logging/logger'

const forward: LogSink = (entry) => {
  window.openpardy.log({
    level: entry.level,
    category: entry.category,
    message: entry.message,
    ...(entry.team === undefined ? {} : { team: entry.team }),
    ...(entry.remote === undefined ? {} : { remote: entry.remote }),
  })
}

const clock = { now: () => Date.now() }

const make = (category: LogCategory): Logger => createLogger(category, { clock, sink: forward })

/** One logger per window category. Components get theirs from `useLog()`. */
export const log = {
  control: make('control'),
  display: make('display'),
} as const
