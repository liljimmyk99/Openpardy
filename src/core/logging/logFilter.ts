// Which lines the Logs window shows (Macpardy `LogFilter`). Defaults: every category, Info and
// above, no team, no search.

import { LOG_LEVELS, type LogCategory, type LogEntry, type LogLevel } from './logEntry'

export interface LogFilter {
  /** `undefined` shows every category. */
  readonly category?: LogCategory | undefined
  readonly minimumLevel: LogLevel
  readonly searchText: string
  /** `undefined` shows every line; a team hides lines about no team. */
  readonly teamName?: string | undefined
}

export const DEFAULT_LOG_FILTER: LogFilter = { minimumLevel: 'info', searchText: '' }

/** Categories in the order the Logs window lists them. */
export const LOG_CATEGORIES: readonly LogCategory[] = [
  'control',
  'display',
  'database',
  'buzzer',
  'network',
]

export const levelRank = (level: LogLevel): number => LOG_LEVELS.indexOf(level)

/** Lowercase without accents, so "wi-fi" finds "Wi-Fi" and "cafe" finds "Café". */
const fold = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()

/** Spaces only, as Swift's `.whitespaces`. */
const trimSpaces = (text: string): string => text.replace(/^[ \t]+|[ \t]+$/g, '')

export function makeMatcher(filter: LogFilter): (entry: LogEntry) => boolean {
  const query = fold(trimSpaces(filter.searchText))
  const minimum = levelRank(filter.minimumLevel)
  return (entry) => {
    if (filter.category !== undefined && entry.category !== filter.category) return false
    if (levelRank(entry.level) < minimum) return false
    if (filter.teamName !== undefined && entry.team !== filter.teamName) return false
    if (query === '') return true
    return [entry.message, entry.team, entry.remote].some(
      (field) => field !== undefined && fold(field).includes(query),
    )
  }
}

export function matches(filter: LogFilter, entry: LogEntry): boolean {
  return makeMatcher(filter)(entry)
}

export function applyFilter<T extends LogEntry>(filter: LogFilter, entries: readonly T[]): T[] {
  return entries.filter(makeMatcher(filter))
}

/** Every team named in `entries`, once each, sorted the way Finder sorts names. */
export function teamNames(entries: readonly LogEntry[]): string[] {
  const names = new Set<string>()
  for (const entry of entries) if (entry.team !== undefined) names.add(entry.team)
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}
