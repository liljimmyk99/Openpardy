// The main process's loggers, one per category (Macpardy `AppLogger`). Lines go to a sink that
// main/index.ts sets at launch: stdout for now; LogCenter and the JSONL log store replace it
// with the Logs window work. Until a sink is set (tests), lines are dropped, though
// `captureLogs` still sees them.

import type { LogCategory, LogEntry } from '../../core/logging/logEntry'
import { createLogger, type LogSink, type Logger } from '../../core/logging/logger'
import { systemClock } from '../util/systemClock'

let currentSink: LogSink = () => undefined

/** Where finished lines go from now on. */
export function setLogSink(sink: LogSink): void {
  currentSink = sink
}

/** Writes each line to stdout as `<time> [<level>] <category>: <message>`. */
export const stdoutSink: LogSink = (entry: LogEntry) => {
  const time = new Date(entry.at).toISOString()
  process.stdout.write(`${time} [${entry.level}] ${entry.category}: ${entry.message}\n`)
}

const make = (category: LogCategory): Logger =>
  createLogger(category, {
    clock: systemClock,
    sink: (entry) => {
      currentSink(entry)
    },
  })

export const AppLogger = {
  control: make('control'),
  display: make('display'),
  /** Shown as Storage in the Logs window. */
  database: make('database'),
  buzzer: make('buzzer'),
  network: make('network'),
} as const
