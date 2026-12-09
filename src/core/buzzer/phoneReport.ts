// What a rejoining page says about how its last connection ended (BuzzerCore
// `PhoneDisconnectReport`). Sent as `diag` in `join`; logged as one plain-words line.

import { describeCloseCode } from './closeCode'
import { formatDuration } from './logDuration'

export type PhoneDisconnectCause =
  /** The page heard nothing from the server for 5 s and gave up. */
  | 'watchdog'
  /** The socket closed (see `closeCode`). */
  | 'socketClose'
  /** The socket reported an error. */
  | 'socketError'
  /** The host removed the phone. */
  | 'removed'
  /** The game session ended. */
  | 'sessionEnded'

const CAUSES: readonly PhoneDisconnectCause[] = [
  'watchdog',
  'socketClose',
  'socketError',
  'removed',
  'sessionEnded',
]

export const REPORT_MAX_STRING_LENGTH = 64
/** Longer than any game; anything above is clamped. */
export const REPORT_MAX_DURATION_MS = 7 * 24 * 60 * 60 * 1000
export const REPORT_MAX_SECONDS_SINCE = 30 * 24 * 60 * 60

export interface PhoneDisconnectReport {
  readonly cause?: PhoneDisconnectCause
  /** WebSocket close code the page saw (0–4999). */
  readonly closeCode?: number
  /** WebSocket close reason the page saw, at most 64 characters. */
  readonly closeReason?: string
  /** How long the connection had been joined. */
  readonly connectedMs?: number
  /** How long the page was hidden during that connection. */
  readonly hiddenMs?: number
  /** Whether the page was hidden when the connection was lost. */
  readonly hiddenAtLoss?: boolean
  /** Seconds between the loss and this `join`. */
  readonly secondsSince?: number
}

/**
 * Reads a report from untrusted JSON. Each field is read on its own, so one bad value only
 * loses that field. Returns undefined when nothing usable was sent.
 */
export function decodePhoneReport(value: unknown): PhoneDisconnectReport | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  const int = (key: string, max: number): number | undefined => {
    const raw = record[key]
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined
    const whole = Math.trunc(Math.max(-1e15, Math.min(1e15, raw)))
    return Math.min(Math.max(whole, 0), max)
  }
  const string = (key: string): string | undefined => {
    const raw = record[key]
    if (typeof raw !== 'string') return undefined
    const trimmed = Array.from(raw).slice(0, REPORT_MAX_STRING_LENGTH).join('')
    return trimmed === '' ? undefined : trimmed
  }
  const causeText = string('cause')
  const cause = CAUSES.find((known) => known === causeText)
  const closeCode = int('closeCode', 4999)
  const closeReason = string('closeReason')
  const connectedMs = int('connectedMs', REPORT_MAX_DURATION_MS)
  const hiddenMs = int('hiddenMs', REPORT_MAX_DURATION_MS)
  const hiddenAtLoss =
    typeof record['hiddenAtLoss'] === 'boolean' ? record['hiddenAtLoss'] : undefined
  const secondsSince = int('secondsSince', REPORT_MAX_SECONDS_SINCE)
  const report: PhoneDisconnectReport = {
    ...(cause === undefined ? {} : { cause }),
    ...(closeCode === undefined ? {} : { closeCode }),
    ...(closeReason === undefined ? {} : { closeReason }),
    ...(connectedMs === undefined ? {} : { connectedMs }),
    ...(hiddenMs === undefined ? {} : { hiddenMs }),
    ...(hiddenAtLoss === undefined ? {} : { hiddenAtLoss }),
    ...(secondsSince === undefined ? {} : { secondsSince }),
  }
  return Object.keys(report).length === 0 ? undefined : report
}

function causeText(report: PhoneDisconnectReport): string | undefined {
  switch (report.cause) {
    case 'watchdog':
      return 'the phone heard nothing from the Mac for 5s (watchdog)'
    case 'socketClose': {
      let text = `the socket closed (${describeCloseCode(report.closeCode)})`
      if (report.closeReason !== undefined && report.closeReason !== '') {
        text += ` “${report.closeReason}”`
      }
      return text
    }
    case 'socketError':
      return 'the socket reported an error'
    default:
      return undefined
  }
}

/**
 * The report in plain words, e.g. "previous connection lost 41s ago after 12m — the phone
 * heard nothing from the Mac for 5s (watchdog); page was hidden for 38s (screen locked or app
 * switched)". The wording matches the self-hosted server, so logs read the same.
 */
export function summarizePhoneReport(report: PhoneDisconnectReport): string {
  let head = 'previous connection'
  if (report.cause === 'removed') head += ' was removed by the host'
  else if (report.cause === 'sessionEnded') head += ' ended with the game session'
  else head += ' lost'
  if (report.secondsSince !== undefined)
    head += ` ${formatDuration(report.secondsSince * 1000)} ago`
  if (report.connectedMs !== undefined) head += ` after ${formatDuration(report.connectedMs)}`
  const cause = causeText(report)
  if (cause !== undefined) head += ` — ${cause}`
  const parts = [head]
  if (report.hiddenAtLoss === true) {
    const duration =
      report.hiddenMs === undefined ? '' : ` (hidden for ${formatDuration(report.hiddenMs)})`
    parts.push(`page was hidden when it was lost${duration}: screen locked or app switched`)
  } else if (report.hiddenMs !== undefined && report.hiddenMs >= 1000) {
    parts.push(
      `page was hidden for ${formatDuration(report.hiddenMs)} (screen locked or app switched)`,
    )
  } else if (report.hiddenMs !== undefined || report.hiddenAtLoss === false) {
    parts.push('page stayed visible')
  }
  return parts.join('; ')
}
