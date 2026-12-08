// The `debug` lines that let a run be reconstructed from its log alone. Each starts with a
// searchable prefix: `tap:`, `menu:`, `shortcut:`, `nav:`, `app:`, `state:`, `phone:`.
//
// Content rule: log IDs, titles, team names, scores, wagers and file names, never clue text,
// answer text, typed editor text or Final answers. For typed text, log only its length.

import { graphemeLength } from '../text/graphemes'

/** A value with a one-line form that is safe to log: IDs and titles, never clue or answer text. */
export interface LogDescribable {
  readonly logDescription: string
}

/** Text already formatted for the log ("Team 2 'Blue'"), logged as is rather than quoted. */
export function logLabel(text: string): LogDescribable {
  return { logDescription: text }
}

function isDescribable(value: unknown): value is LogDescribable {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { logDescription?: unknown }).logDescription === 'string'
  )
}

/** `logDescription` for describable values, `none` for null/undefined, strings quoted. */
export function describe(value: unknown): string {
  if (value === null || value === undefined) return 'none'
  if (isDescribable(value)) return value.logDescription
  if (typeof value === 'string') return `'${value}'`
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value)
  }
  return JSON.stringify(value)
}

/** Value equality for `change`: describable values by description, the rest structurally. */
export function isSameLogValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if ((a === null || a === undefined) && (b === null || b === undefined)) return true
  if (isDescribable(a) && isDescribable(b)) return a.logDescription === b.logDescription
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  return keysA.every((key) =>
    isSameLogValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  )
}

/** "length 12", for typed text that must not be logged. */
export function lengthOf(text: string): string {
  return `length ${graphemeLength(text)}`
}

/** The `state: <field>: <old> → <new> (<reason>)` line, or undefined when nothing changed. */
export function changeMessage(
  field: string,
  from: unknown,
  to: unknown,
  reason?: string,
): string | undefined {
  if (isSameLogValue(from, to)) return undefined
  const suffix = reason === undefined ? '' : ` (${reason})`
  return `state: ${field}: ${describe(from)} → ${describe(to)}${suffix}`
}
