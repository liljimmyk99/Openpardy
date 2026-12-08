/** How important a log line is, lowest first. */
export type LogLevel = 'debug' | 'info' | 'notice' | 'warning' | 'error'

export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'notice', 'warning', 'error']

/** Which part of the app wrote a line. `database` is shown as Storage. */
export type LogCategory = 'control' | 'display' | 'database' | 'buzzer' | 'network'

/** One log line. `team` and `remote` let the Logs window filter lines about one phone. */
export interface LogEntry {
  /** Epoch milliseconds, from the injected clock. */
  readonly at: number
  readonly level: LogLevel
  readonly category: LogCategory
  readonly message: string
  readonly team?: string
  readonly remote?: string
}
