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

/**
 * `captureLogs` for async work: everything logged until `body` settles, including by other
 * work running meanwhile. Tests run one at a time, so that is only the code under test.
 */
export async function captureLogsAsync(body: () => Promise<void>): Promise<CapturedLogs> {
  const entries: LogEntry[] = []
  active.push(entries)
  try {
    await body()
  } finally {
    const index = active.lastIndexOf(entries)
    if (index !== -1) active.splice(index, 1)
  }
  return { entries, messages: entries.map((entry) => entry.message) }
}
