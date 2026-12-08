import type { Clock } from '../util/clock'
import { recordCaptured } from './captureLogs'
import type { LogCategory, LogEntry, LogLevel } from './logEntry'
import { changeMessage } from './verbose'

/** Who a line is about, so the Logs window can filter lines about one team or phone. */
export interface LogMeta {
  readonly team?: string | undefined
  readonly remote?: string | undefined
}

export interface ChangeOptions extends LogMeta {
  readonly reason?: string | undefined
}

/** Where finished entries go. Main forwards them to `LogCenter`; tests usually drop them. */
export type LogSink = (entry: LogEntry) => void

export const discardLogs: LogSink = () => undefined

/** A category's logger, with the verbose helpers of Macpardy's `MacpardyLogger`. */
export interface Logger {
  readonly category: LogCategory
  debug(message: string, meta?: LogMeta): void
  info(message: string, meta?: LogMeta): void
  notice(message: string, meta?: LogMeta): void
  warning(message: string, meta?: LogMeta): void
  error(message: string, meta?: LogMeta): void
  /** `state: <field>: <old> → <new> (<reason>)`, or nothing when the value didn't change. */
  change(field: string, from: unknown, to: unknown, options?: ChangeOptions): void
  /** A state line that isn't a single `old → new` value. */
  state(message: string, meta?: LogMeta): void
  tap(message: string): void
  menu(message: string): void
  /** `shortcut: ⌘R Reveal answer`. */
  shortcut(keys: string, message: string): void
  nav(message: string): void
  app(message: string): void
  phone(message: string, meta?: LogMeta): void
}

export function createLogger(
  category: LogCategory,
  options: { readonly clock: Clock; readonly sink: LogSink },
): Logger {
  const write = (level: LogLevel, message: string, meta: LogMeta = {}): void => {
    const entry: LogEntry = {
      at: options.clock.now(),
      level,
      category,
      message,
      ...(meta.team === undefined ? {} : { team: meta.team }),
      ...(meta.remote === undefined ? {} : { remote: meta.remote }),
    }
    recordCaptured(entry)
    options.sink(entry)
  }
  const debug = (message: string, meta?: LogMeta): void => {
    write('debug', message, meta)
  }
  return {
    category,
    debug,
    info: (message, meta) => {
      write('info', message, meta)
    },
    notice: (message, meta) => {
      write('notice', message, meta)
    },
    warning: (message, meta) => {
      write('warning', message, meta)
    },
    error: (message, meta) => {
      write('error', message, meta)
    },
    change: (field, from, to, { reason, ...meta } = {}) => {
      const message = changeMessage(field, from, to, reason)
      if (message !== undefined) debug(message, meta)
    },
    state: (message, meta) => {
      debug(`state: ${message}`, meta)
    },
    tap: (message) => {
      debug(`tap: ${message}`)
    },
    menu: (message) => {
      debug(`menu: ${message}`)
    },
    shortcut: (keys, message) => {
      debug(`shortcut: ${keys} ${message}`)
    },
    nav: (message) => {
      debug(`nav: ${message}`)
    },
    app: (message) => {
      debug(`app: ${message}`)
    },
    phone: (message, meta) => {
      debug(`phone: ${message}`, meta)
    },
  }
}
