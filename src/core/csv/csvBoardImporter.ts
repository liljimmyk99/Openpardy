// Turns a CSV file into a game's boards (Macpardy `CSVBoardImporter`): Openpardy, Double
// Openpardy and Final. One row per clue; see docs/csv-import.md. Every problem in the file is
// collected, so the user can fix them all in one pass. If there are any, nothing is imported.

import type { Translate } from '../i18n/translator'
import type { OpenpardyBoard } from '../model/board'
import * as BoardDefaults from '../model/boardDefaults'
import type { Question } from '../model/question'
import { makeQuestion } from '../model/question'
import { ROUND_DISPLAY_NAME_KEY, type RoundKind } from '../model/round'
import type { IdGenerator } from '../util/ids'
import { CsvParseException, parseCsvBytes, type CsvParseError, type CsvRecord } from './csvParser'

// MARK: - Schema

/** Column headers. Fixed English identifiers; not localized. In template order. */
export const CSV_COLUMNS = [
  'round',
  'category',
  'value',
  'question',
  'answer',
  'daily_double',
] as const
export type CsvColumn = (typeof CSV_COLUMNS)[number]

/** Values allowed in the `round` column (case-insensitive). */
export const CSV_ROUND_NAMES = ['single', 'double', 'final'] as const
export type CsvRoundName = (typeof CSV_ROUND_NAMES)[number]

export const CSV_ROUND_KIND = {
  single: 'openpardy',
  double: 'doubleOpenpardy',
  final: 'finalOpenpardy',
} as const satisfies Record<CsvRoundName, RoundKind>

/** Categories per round, matching the game editor. */
export const CSV_CATEGORIES_PER_ROUND = 6

/** Point values for each clue in a category, matching the game editor. */
export function csvRoundValues(round: CsvRoundName): readonly number[] {
  switch (round) {
    case 'single':
      return BoardDefaults.ROUND1_VALUES
    case 'double':
      return BoardDefaults.ROUND2_VALUES
    case 'final':
      return []
  }
}

const YES_VALUES = new Set(['yes', 'y', 'true', '1', 'x'])
const NO_VALUES = new Set(['no', 'n', 'false', '0', ''])

// MARK: - Issues

export type CsvIssueKind =
  /** The file has no header row. */
  | { readonly kind: 'emptyFile' }
  /** The file isn't UTF-8 text. */
  | { readonly kind: 'notUTF8' }
  /** A quoted cell is never closed. */
  | { readonly kind: 'unclosedQuote' }
  /** Text follows a closing quote inside a cell. */
  | { readonly kind: 'textAfterQuote' }
  /** A required column header is missing. */
  | { readonly kind: 'missingColumn' }
  /** A column header appears more than once. */
  | { readonly kind: 'duplicateColumn' }
  /** The row has filled cells to the right of the last column. */
  | { readonly kind: 'extraCells' }
  /** A required cell is empty. */
  | { readonly kind: 'emptyCell' }
  /** The `round` cell isn't single, double, or final. */
  | { readonly kind: 'unknownRound'; readonly text: string }
  /** The `value` cell isn't a whole number. */
  | { readonly kind: 'notANumber'; readonly text: string }
  /** The value isn't one of the round's point values. */
  | {
      readonly kind: 'valueNotAllowed'
      readonly value: number
      readonly allowed: readonly number[]
    }
  /** The category already has a clue with this value. */
  | { readonly kind: 'duplicateValue'; readonly value: number }
  /** The `daily_double` cell isn't yes or no. */
  | { readonly kind: 'badDailyDouble'; readonly text: string }
  /** The category is missing clues for these values. */
  | {
      readonly kind: 'missingValues'
      readonly category: string
      readonly values: readonly number[]
    }
  /** The round has the wrong number of categories. */
  | {
      readonly kind: 'wrongCategoryCount'
      readonly round: string
      readonly found: number
      readonly expected: number
    }
  /** No rows for this round. */
  | { readonly kind: 'missingRound'; readonly round: string }
  /** More than one Final row. */
  | { readonly kind: 'duplicateFinal' }
  /** The Final row has a value. */
  | { readonly kind: 'finalHasValue' }
  /** The Final row is marked as a Daily Double. */
  | { readonly kind: 'finalIsDailyDouble' }
  /** The cell still holds the template's default text. A warning only; never blocks import. */
  | { readonly kind: 'defaultText' }

/**
 * One problem in the file. `row` is the spreadsheet row (the header is row 1) and `column`
 * the column header, when the problem is in a cell.
 */
export interface CsvIssue {
  readonly row: number | undefined
  readonly column: CsvColumn | undefined
  readonly issue: CsvIssueKind
}

export class CsvImportError extends Error {
  constructor(readonly issues: readonly CsvIssue[]) {
    super(`csv import: ${issues.length} issue(s)`)
    this.name = 'CsvImportError'
  }
}

const issue = (
  row: number | undefined,
  column: CsvColumn | undefined,
  kind: CsvIssueKind,
): CsvIssue => ({ row, column, issue: kind })

// MARK: - Import

export interface CsvImportDeps {
  readonly t: Translate
  readonly newId: IdGenerator
}

/**
 * Parses `bytes` and builds the game's three boards. `title` names the game (the app uses the
 * CSV's file name).
 *
 * @throws CsvImportError listing every problem found.
 */
export function importCsvBoards(
  bytes: Uint8Array,
  title: string,
  deps: CsvImportDeps,
): OpenpardyBoard[] {
  let records: CsvRecord[]
  try {
    records = parseCsvBytes(bytes)
  } catch (error) {
    if (error instanceof CsvParseException)
      throw new CsvImportError([issueForParseError(error.error)])
    throw error
  }
  return importCsvRecords(records, title, deps)
}

interface CategoryDraft {
  readonly title: string
  readonly firstRow: number
  readonly clues: Map<number, Question>
}

interface RoundDraft {
  readonly firstRow: number
  readonly categories: CategoryDraft[]
}

const sameTitle = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** Categories are matched by title, ignoring case, in order of first appearance. */
function categoryFor(draft: RoundDraft, title: string, row: number): CategoryDraft {
  const existing = draft.categories.find((category) => sameTitle(category.title, title))
  if (existing !== undefined) return existing
  const category: CategoryDraft = { title, firstRow: row, clues: new Map() }
  draft.categories.push(category)
  return category
}

function columnIndexes(header: CsvRecord): {
  indexes: Map<CsvColumn, number>
  duplicates: CsvColumn[]
} {
  const indexes = new Map<CsvColumn, number>()
  const duplicates: CsvColumn[] = []
  header.fields.forEach((name, index) => {
    const column = asColumn(name.trim().toLowerCase())
    if (column === undefined) return
    if (indexes.has(column)) duplicates.push(column)
    else indexes.set(column, index)
  })
  return { indexes, duplicates }
}

function asColumn(text: string): CsvColumn | undefined {
  return CSV_COLUMNS.find((column) => column === text)
}

function asRoundName(text: string): CsvRoundName | undefined {
  return CSV_ROUND_NAMES.find((name) => name === text)
}

function cellReader(
  record: CsvRecord,
  indexes: ReadonlyMap<CsvColumn, number>,
): (column: CsvColumn) => string {
  return (column) => {
    const index = indexes.get(column)
    if (index === undefined) return ''
    return (record.fields[index] ?? '').trim()
  }
}

export function importCsvRecords(
  records: readonly CsvRecord[],
  title: string,
  deps: CsvImportDeps,
): OpenpardyBoard[] {
  const issues: CsvIssue[] = []

  const [header] = records
  if (header === undefined || !header.fields.some((field) => field.trim() !== '')) {
    throw new CsvImportError([issue(undefined, undefined, { kind: 'emptyFile' })])
  }

  // Header
  const { indexes, duplicates } = columnIndexes(header)
  for (const column of duplicates)
    issues.push(issue(header.row, column, { kind: 'duplicateColumn' }))
  for (const column of CSV_COLUMNS) {
    if (!indexes.has(column)) issues.push(issue(header.row, column, { kind: 'missingColumn' }))
  }
  if (issues.length > 0) throw new CsvImportError(issues)

  const lastColumnIndex = header.fields.length - 1

  // Rows
  const rounds = new Map<CsvRoundName, RoundDraft>()
  const finalRows: { row: number; category: string; clue: string; response: string }[] = []

  for (const record of records.slice(1)) {
    // Spreadsheet apps often leave empty rows; skip them.
    if (record.fields.every((field) => field.trim() === '')) continue

    const { row } = record
    const cell = cellReader(record, indexes)

    if (record.fields.slice(lastColumnIndex + 1).some((field) => field.trim() !== '')) {
      issues.push(issue(row, undefined, { kind: 'extraCells' }))
    }

    const roundText = cell('round')
    const category = cell('category')
    const clue = cell('question')
    const response = cell('answer')
    const valueText = cell('value')
    const dailyDoubleText = cell('daily_double')

    const rowIssues: CsvIssue[] = []
    if (category === '') rowIssues.push(issue(row, 'category', { kind: 'emptyCell' }))
    if (clue === '') rowIssues.push(issue(row, 'question', { kind: 'emptyCell' }))
    if (response === '') rowIssues.push(issue(row, 'answer', { kind: 'emptyCell' }))

    let roundName: CsvRoundName | undefined
    if (roundText === '') {
      rowIssues.push(issue(row, 'round', { kind: 'emptyCell' }))
    } else {
      roundName = asRoundName(roundText.toLowerCase())
      if (roundName === undefined) {
        rowIssues.push(issue(row, 'round', { kind: 'unknownRound', text: roundText }))
      }
    }

    let dailyDouble: boolean | undefined
    const dailyDoubleKey = dailyDoubleText.toLowerCase()
    if (YES_VALUES.has(dailyDoubleKey)) dailyDouble = true
    else if (NO_VALUES.has(dailyDoubleKey)) dailyDouble = false
    else
      rowIssues.push(issue(row, 'daily_double', { kind: 'badDailyDouble', text: dailyDoubleText }))

    if (roundName === undefined) {
      issues.push(...rowIssues)
      continue
    }

    if (roundName === 'final') {
      if (valueText !== '' && valueText !== '0') {
        rowIssues.push(issue(row, 'value', { kind: 'finalHasValue' }))
      }
      if (dailyDouble === true) {
        rowIssues.push(issue(row, 'daily_double', { kind: 'finalIsDailyDouble' }))
      }
      if (finalRows.length > 0) rowIssues.push(issue(row, 'round', { kind: 'duplicateFinal' }))
      finalRows.push({ row, category, clue, response })
      issues.push(...rowIssues)
      continue
    }

    const allowed = csvRoundValues(roundName)
    let value: number | undefined
    if (valueText === '') {
      rowIssues.push(issue(row, 'value', { kind: 'emptyCell' }))
    } else {
      const number = parseCsvNumber(valueText)
      if (number === undefined) {
        rowIssues.push(issue(row, 'value', { kind: 'notANumber', text: valueText }))
      } else if (allowed.includes(number)) {
        value = number
      } else {
        rowIssues.push(issue(row, 'value', { kind: 'valueNotAllowed', value: number, allowed }))
      }
    }

    // Group by category even when other cells are bad, so count and duplicate checks still run.
    let draft = rounds.get(roundName)
    if (draft === undefined) {
      draft = { firstRow: row, categories: [] }
      rounds.set(roundName, draft)
    }
    if (category !== '') {
      const categoryDraft = categoryFor(draft, category, row)
      if (value !== undefined) {
        if (categoryDraft.clues.has(value)) {
          rowIssues.push(issue(row, 'value', { kind: 'duplicateValue', value }))
        } else {
          categoryDraft.clues.set(
            value,
            makeQuestion({
              id: deps.newId(),
              value,
              clue,
              response,
              isDailyDouble: dailyDouble ?? false,
            }),
          )
        }
      }
    }

    issues.push(...rowIssues)
  }

  // Round-level checks
  const lastRow = records.at(-1)?.row ?? 1
  for (const roundName of ['single', 'double'] as const) {
    const draft = rounds.get(roundName)
    if (draft === undefined) {
      issues.push(issue(lastRow, 'round', { kind: 'missingRound', round: roundName }))
      continue
    }
    if (draft.categories.length !== CSV_CATEGORIES_PER_ROUND) {
      issues.push(
        issue(draft.firstRow, 'category', {
          kind: 'wrongCategoryCount',
          round: roundName,
          found: draft.categories.length,
          expected: CSV_CATEGORIES_PER_ROUND,
        }),
      )
    }
    for (const category of draft.categories) {
      const missing = csvRoundValues(roundName).filter((value) => !category.clues.has(value))
      if (missing.length > 0) {
        issues.push(
          issue(category.firstRow, 'value', {
            kind: 'missingValues',
            category: category.title,
            values: missing,
          }),
        )
      }
    }
  }
  if (finalRows.length === 0) {
    issues.push(issue(lastRow, 'round', { kind: 'missingRound', round: 'final' }))
  }

  const single = rounds.get('single')
  const double = rounds.get('double')
  const [finalRow] = finalRows
  if (issues.length > 0 || single === undefined || double === undefined || finalRow === undefined) {
    throw new CsvImportError(sortedByLocation(issues))
  }

  const trimmedTitle = title.trim()
  const boardTitle = (round: RoundKind): string =>
    `${trimmedTitle} - ${deps.t(ROUND_DISPLAY_NAME_KEY[round])}`
  const makeCategories = (draft: RoundDraft, values: readonly number[]) =>
    draft.categories.map((category) => ({
      id: deps.newId(),
      title: category.title,
      questions: values.flatMap((value) => {
        const question = category.clues.get(value)
        return question === undefined ? [] : [question]
      }),
    }))

  return [
    {
      id: deps.newId(),
      title: boardTitle('openpardy'),
      round: 'openpardy',
      categories: makeCategories(single, csvRoundValues('single')),
    },
    {
      id: deps.newId(),
      title: boardTitle('doubleOpenpardy'),
      round: 'doubleOpenpardy',
      categories: makeCategories(double, csvRoundValues('double')),
    },
    {
      id: deps.newId(),
      title: boardTitle('finalOpenpardy'),
      round: 'finalOpenpardy',
      categories: [
        {
          id: deps.newId(),
          title: finalRow.category,
          questions: [
            makeQuestion({
              id: deps.newId(),
              value: 0,
              clue: finalRow.clue,
              response: finalRow.response,
            }),
          ],
        },
      ],
    },
  ]
}

// MARK: - Default text

/**
 * Cells that still hold the default text from `BoardDefaults` (the downloaded template).
 * Warnings only: the file is still a valid game. Returns nothing if the file can't be read as
 * a game. A category cell is reported once, on the category's first row.
 */
export function defaultTextWarnings(bytes: Uint8Array, t: Translate): CsvIssue[] {
  let records: CsvRecord[]
  try {
    records = parseCsvBytes(bytes)
  } catch {
    return []
  }
  const [header] = records
  if (header === undefined) return []
  const { indexes } = columnIndexes(header)
  if (!CSV_COLUMNS.every((column) => indexes.has(column))) return []

  const categoryOrder = new Map<CsvRoundName, string[]>()
  const warnings: CsvIssue[] = []
  const warn = (row: number, column: CsvColumn): void => {
    warnings.push(issue(row, column, { kind: 'defaultText' }))
  }

  for (const record of records.slice(1)) {
    const cell = cellReader(record, indexes)
    const roundName = asRoundName(cell('round').toLowerCase())
    if (roundName === undefined) continue

    const category = cell('category')
    const clue = cell('question')
    const response = cell('answer')

    if (roundName === 'final') {
      if (category === BoardDefaults.finalCategory(t).trim()) warn(record.row, 'category')
      if (clue === BoardDefaults.finalClue(t).trim()) warn(record.row, 'question')
      if (response === BoardDefaults.finalAnswer(t).trim()) warn(record.row, 'answer')
      continue
    }

    const value = parseCsvNumber(cell('value'))
    if (category === '' || value === undefined) continue

    const categories = categoryOrder.get(roundName) ?? []
    let index = categories.findIndex((title) => sameTitle(title, category))
    const isNewCategory = index === -1
    if (isNewCategory) {
      categories.push(category)
      index = categories.length - 1
    }
    categoryOrder.set(roundName, categories)

    const number = index + 1
    if (isNewCategory && category === BoardDefaults.categoryTitle(number, t).trim()) {
      warn(record.row, 'category')
    }
    if (clue === BoardDefaults.clue(number, value, t).trim()) warn(record.row, 'question')
    if (response === BoardDefaults.answer(number, value, t).trim()) warn(record.row, 'answer')
  }
  return warnings
}

// MARK: - Helpers

/**
 * Accepts whole numbers, optionally with a leading `$` or thousands separators (`$1,000`),
 * since spreadsheets often format them that way.
 */
export function parseCsvNumber(text: string): number | undefined {
  let cleaned = text.startsWith('$') ? text.slice(1) : text
  cleaned = cleaned.replaceAll(',', '')
  if (cleaned.endsWith('.0')) cleaned = cleaned.slice(0, -2)
  if (!/^[+-]?\d+$/.test(cleaned)) return undefined
  const value = Number(cleaned)
  return Number.isSafeInteger(value) ? value : undefined
}

function issueForParseError(error: CsvParseError): CsvIssue {
  switch (error.kind) {
    case 'notUTF8':
      return issue(undefined, undefined, { kind: 'notUTF8' })
    case 'unclosedQuote':
      return issue(error.row, undefined, { kind: 'unclosedQuote' })
    case 'unexpectedCharacterAfterQuote':
      return issue(error.row, undefined, { kind: 'textAfterQuote' })
  }
}

/** Sorts by row, then column order, keeping the original order for ties. File issues first. */
function sortedByLocation(issues: readonly CsvIssue[]): CsvIssue[] {
  const key = (item: CsvIssue): [number, number] => [
    item.row ?? 0,
    item.column === undefined ? -1 : CSV_COLUMNS.indexOf(item.column),
  ]
  return [...issues].sort((a, b) => {
    const [ar, ac] = key(a)
    const [br, bc] = key(b)
    return ar - br || ac - bc
  })
}
