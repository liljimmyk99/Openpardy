import type { LogEntry } from './logEntry'

/** What `captureLogs` saw. */
export interface CapturedLogs {
  readonly entries: readonly LogEntry[]
  readonly messages: readonly string[]
}

const active: LogEntry[][] = []

/** Called by every logger: hands the entry to the innermost running `captureLogs`, if any. */
export function recordCaptured(entry: LogEntry): void {
  active.at(-1)?.push(entry)
}

/**
 * Runs `body` and returns every entry logged while it ran, so tests can check what was
 * logged (and what wasn't). Synchronous only.
 */
export function captureLogs(body: () => void): CapturedLogs {
  const entries: LogEntry[] = []
  active.push(entries)
  try {
    body()
  } finally {
    active.pop()
  }
  return { entries, messages: entries.map((entry) => entry.message) }
}
