import type { TranslationKey } from '../../../core/i18n/translator'
import type { LogCategory, LogLevel } from '../../../core/logging/logEntry'

/** Lines within this many pixels of the bottom count as "at the bottom" (Macpardy: 24). */
export const FOLLOW_TOLERANCE_PX = 24

export function isAtBottom(metrics: {
  readonly scrollTop: number
  readonly clientHeight: number
  readonly scrollHeight: number
}): boolean {
  return metrics.scrollTop + metrics.clientHeight >= metrics.scrollHeight - FOLLOW_TOLERANCE_PX
}

const CATEGORY_TITLE: Record<LogCategory, TranslationKey> = {
  control: 'logs.category.control',
  display: 'logs.category.display',
  database: 'logs.category.storage',
  buzzer: 'logs.category.buzzer',
  network: 'logs.category.network',
}

const LEVEL_TITLE: Record<LogLevel, TranslationKey> = {
  debug: 'logs.level.debug',
  info: 'logs.level.info',
  notice: 'logs.level.notice',
  warning: 'logs.level.warning',
  error: 'logs.level.error',
}

/** `logs.category.<name>`: the database category is shown as Storage. */
export const categoryTitleKey = (category: LogCategory): TranslationKey => CATEGORY_TITLE[category]

export const levelTitleKey = (level: LogLevel): TranslationKey => LEVEL_TITLE[level]

/** Warnings and errors are tinted; quieter lines use the normal text color. */
export const isProminent = (level: LogLevel): boolean => level === 'warning' || level === 'error'

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
})

/** `02:03:22 PM`, the row's time (Macpardy `hh:mm:ss a`). */
export const formatRowTime = (at: number): string => timeFormat.format(at)

const runFormat = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
})

/** An earlier run in the Run picker: its launch date and time. */
export const formatRunDate = (startedAt: number): string => runFormat.format(startedAt)

/** The Run picker's value for the live log. */
export const LIVE_SOURCE = 'live'
