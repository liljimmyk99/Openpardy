// How log lines are written to disk and read back (Macpardy `LogEntry` JSONL coding, text
// export line and file names). The JSONL shape matches Macpardy's so exported logs from both
// apps read the same: sorted keys, ISO date with milliseconds in UTC, `storage` for the
// database category, `teamName` for the team.

import { z } from 'zod'
import { LOG_LEVELS, type LogCategory, type LogEntry } from './logEntry'

/** A line that has been through the log center: it has an id (uppercase UUID). */
export interface StoredLogEntry extends LogEntry {
  readonly id: string
}

/**
 * Minutes the local time is ahead of UTC at a given moment (Athens in summer: 180). Main passes
 * `(at) => -new Date(at).getTimezoneOffset()`; tests pass a constant.
 */
export type UtcOffset = (epochMs: number) => number

export const utcOffsetZero: UtcOffset = () => 0

/** The category as written in files and shown in text logs. */
const FILE_CATEGORY: Record<LogCategory, string> = {
  control: 'control',
  display: 'display',
  database: 'storage',
  buzzer: 'buzzer',
  network: 'network',
}

const CATEGORY_FROM_FILE: Record<string, LogCategory> = {
  control: 'control',
  display: 'display',
  storage: 'database',
  buzzer: 'buzzer',
  network: 'network',
}

const lineSchema = z.object({
  category: z.string(),
  date: z.string(),
  id: z.string(),
  level: z.enum(LOG_LEVELS as [string, ...string[]]),
  message: z.string(),
  remote: z.string().optional(),
  teamName: z.string().optional(),
})

/** One JSONL line, without the trailing newline. Keys are sorted, as Macpardy writes them. */
export function encodeLine(entry: StoredLogEntry): string {
  const line: Record<string, string> = {
    category: FILE_CATEGORY[entry.category],
    date: new Date(entry.at).toISOString(),
    id: entry.id,
    level: entry.level,
    message: entry.message,
  }
  if (entry.remote !== undefined) line['remote'] = entry.remote
  if (entry.team !== undefined) line['teamName'] = entry.team
  return JSON.stringify(line)
}

/** Every line that decodes; blank or malformed lines are skipped. */
export function decodeLines(text: string): StoredLogEntry[] {
  const entries: StoredLogEntry[] = []
  for (const raw of text.split('\n')) {
    if (raw.trim() === '') continue
    let json: unknown
    try {
      json = JSON.parse(raw)
    } catch {
      continue
    }
    const parsed = lineSchema.safeParse(json)
    if (!parsed.success) continue
    const category = CATEGORY_FROM_FILE[parsed.data.category]
    const at = Date.parse(parsed.data.date)
    if (category === undefined || Number.isNaN(at)) continue
    entries.push({
      id: parsed.data.id,
      at,
      level: parsed.data.level as LogEntry['level'],
      category,
      message: parsed.data.message,
      ...(parsed.data.teamName === undefined ? {} : { team: parsed.data.teamName }),
      ...(parsed.data.remote === undefined ? {} : { remote: parsed.data.remote }),
    })
  }
  return entries
}

const pad = (value: number, length = 2): string => String(value).padStart(length, '0')

/** The wall-clock fields of `epochMs` shifted by the local offset. */
function localParts(epochMs: number, offset: UtcOffset) {
  const shifted = new Date(epochMs + offset(epochMs) * 60_000)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    millisecond: shifted.getUTCMilliseconds(),
  }
}

/** `2026-11-02 14:03:22.123 info    [buzzer] message`, in local time, for the exported `.log`. */
export function textLine(entry: LogEntry, offset: UtcOffset): string {
  const p = localParts(entry.at, offset)
  const date = `${p.year}-${pad(p.month)}-${pad(p.day)}`
  const time = `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}.${pad(p.millisecond, 3)}`
  return `${date} ${time} ${entry.level.padEnd(7)} [${FILE_CATEGORY[entry.category]}] ${entry.message}`
}

/** The text log for a whole run: one line per entry, ending in a newline. */
export function textLog(entries: readonly LogEntry[], offset: UtcOffset): string {
  return entries.map((entry) => `${textLine(entry, offset)}\n`).join('')
}

export const RUN_FILE_PREFIX = 'openpardy-'
export const RUN_FILE_EXTENSION = '.jsonl'
const RUN_STAMP = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/

/** `openpardy-20261102T140322Z.jsonl`: the launch time in UTC, no colons (Windows). */
export function runFileName(launchedAt: number): string {
  const d = new Date(launchedAt)
  const stamp =
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  return `${RUN_FILE_PREFIX}${stamp}${RUN_FILE_EXTENSION}`
}

/** The launch time in a run file's name, or `undefined` if it isn't a run file. */
export function runDateFromFileName(name: string): number | undefined {
  if (!name.startsWith(RUN_FILE_PREFIX) || !name.endsWith(RUN_FILE_EXTENSION)) return undefined
  const stamp = name.slice(RUN_FILE_PREFIX.length, -RUN_FILE_EXTENSION.length)
  const match = RUN_STAMP.exec(stamp)
  if (match === null) return undefined
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ]
  const at = Date.UTC(year, month - 1, day, hour, minute, second)
  // Reject dates that roll over (month 13, Feb 30): the name must round-trip.
  return runFileName(at) === name ? at : undefined
}

/** `Openpardy-Logs-2026-11-02-1403.zip`, in local time. */
export function archiveFileName(exportedAt: number, offset: UtcOffset): string {
  const p = localParts(exportedAt, offset)
  return `Openpardy-Logs-${p.year}-${pad(p.month)}-${pad(p.day)}-${pad(p.hour)}${pad(p.minute)}.zip`
}
