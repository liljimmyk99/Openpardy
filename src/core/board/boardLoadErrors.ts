// What went wrong reading a board file (Macpardy `BoardLoader.LoadError`, `JSONProblem`,
// `PackageError`), as data. Messages are made by `boardLoadReport.ts`.

import type { z } from 'zod'
import type { CsvIssue } from '../csv/csvBoardImporter'
import type { ShapeError } from './boardDraft'

/** What's wrong with a JSON value, at `JSONProblem.path`. */
export type JSONProblemKind =
  'notJSON' | 'missingField' | 'wrongType' | 'nullValue' | 'invalidValue'

export interface JSONProblem {
  readonly kind: JSONProblemKind
  /** e.g. `boards[0].categories[2].questions[1].clue`; undefined for the whole file. */
  readonly path: string | undefined
}

export type PackageError = 'missingBoardFile' | 'archiveUnreadable' | 'archiveWriteFailed'

export type LoadError =
  | { readonly kind: 'unsupportedFileType'; readonly fileExtension: string }
  | { readonly kind: 'unreadable'; readonly detail: string }
  | { readonly kind: 'csv'; readonly issues: readonly CsvIssue[] }
  /** `inPackage`: the JSON came from `board.json` inside a package. */
  | { readonly kind: 'json'; readonly problem: JSONProblem; readonly inPackage: boolean }
  | { readonly kind: 'package'; readonly error: PackageError }
  | { readonly kind: 'newerFormat'; readonly version: number }
  | { readonly kind: 'shape'; readonly error: ShapeError }

/** Thrown by the loader; `error` says what and where. */
export class BoardLoadError extends Error {
  constructor(readonly error: LoadError) {
    super(`board load: ${error.kind}`)
    this.name = 'BoardLoadError'
  }
}

/** `boards[0].categories[2].title`, or undefined for an empty path (Macpardy `fieldPath`). */
export function fieldPath(path: readonly PropertyKey[]): string | undefined {
  if (path.length === 0) return undefined
  let out = ''
  for (const key of path) {
    if (typeof key === 'number') out += `[${key}]`
    else out += out === '' ? String(key) : `.${String(key)}`
  }
  return out
}

type Lookup = { readonly found: true; readonly value: unknown } | { readonly found: false }

function lookup(raw: unknown, path: readonly PropertyKey[]): Lookup {
  let current: unknown = raw
  for (const key of path) {
    if (typeof current !== 'object' || current === null) return { found: false }
    if (!Object.hasOwn(current, key)) return { found: false }
    current = (current as Record<PropertyKey, unknown>)[key]
  }
  return { found: true, value: current }
}

/**
 * The first zod issue as Swift's `DecodingError` would report it. `raw` is the parsed JSON,
 * used to tell a missing key from `null` from a value of the wrong type.
 */
export function jsonProblemFromZod(error: z.ZodError, raw: unknown): JSONProblem {
  const issue = error.issues[0]
  if (issue === undefined) return { kind: 'invalidValue', path: undefined }
  const path = issue.path
  const where = fieldPath(path)
  if (issue.code !== 'invalid_type') return { kind: 'invalidValue', path: where }

  const value = lookup(raw, path)
  if (!value.found) return { kind: 'missingField', path: where }
  if (value.value === null) return { kind: 'nullValue', path: where }
  // A number where a whole number is needed: Swift says the number doesn't fit (invalid value).
  if (
    typeof value.value === 'number' &&
    (issue.expected === 'int' || issue.expected === 'number')
  ) {
    return { kind: 'invalidValue', path: where }
  }
  return { kind: 'wrongType', path: where }
}
