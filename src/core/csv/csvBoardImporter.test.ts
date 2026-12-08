// Ported from Macpardy CSVBoardImporterTests.
import { describe, expect, it } from 'vitest'
import { decodeGameJson, encodeBoardFileJson } from '../board/boardFile'
import { makeBoards } from '../board/boardDraft'
import { testTranslate as t } from '../game/testing'
import type { OpenpardyBoard } from '../model/board'
import * as BoardDefaults from '../model/boardDefaults'
import { sequentialIds } from '../util/ids'
import {
  CsvImportError,
  defaultTextWarnings,
  importCsvBoards,
  type CsvColumn,
  type CsvIssue,
  type CsvIssueKind,
} from './csvBoardImporter'
import { csvTemplateBytes, csvTemplateRows } from './csvBoardTemplate'
import { csvIssueLocation, csvIssueMessage } from './csvIssueMessages'
import { writeCsv } from './csvParser'

const header = ['round', 'category', 'value', 'question', 'answer', 'daily_double']
const deps = () => ({ t, newId: sequentialIds() })
const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)

/**
 * A complete, valid game: 6×5 single, 6×5 double, one final (62 rows). `rows[i]` is
 * spreadsheet row `i + 1`: the header is row 1, single round is rows 2–31, double round
 * 32–61, final row 62.
 */
function validRows(): string[][] {
  const rows = [[...header]]
  const rounds: [string, number[]][] = [
    ['single', [200, 400, 600, 800, 1000]],
    ['double', [400, 800, 1200, 1600, 2000]],
  ]
  for (const [round, values] of rounds) {
    for (let c = 1; c <= 6; c++) {
      for (const value of values) {
        rows.push([
          round,
          `${round} cat ${c}`,
          String(value),
          `Clue ${round} ${c} ${value}`,
          `Answer ${c} ${value}`,
          'no',
        ])
      }
    }
  }
  rows.push(['final', 'Final Cat', '', 'Final clue', 'Final answer', ''])
  return rows
}

function row(rows: string[][], index: number): string[] {
  const found = rows[index]
  if (found === undefined) throw new Error(`no row ${index}`)
  return found
}

const importRows = (rows: string[][], title = 'Test Game'): OpenpardyBoard[] =>
  importCsvBoards(utf8(writeCsv(rows)), title, deps())

function issuesOf(data: Uint8Array | string[][]): readonly CsvIssue[] {
  const bytes = data instanceof Uint8Array ? data : utf8(writeCsv(data))
  try {
    importCsvBoards(bytes, 'Test', deps())
  } catch (error) {
    if (error instanceof CsvImportError) return error.issues
    throw error
  }
  throw new Error('Expected the import to fail')
}

const issue = (
  rowNumber: number | undefined,
  column: CsvColumn | undefined,
  kind: CsvIssueKind,
): CsvIssue => ({ row: rowNumber, column, issue: kind })

const board = (boards: OpenpardyBoard[], index: number): OpenpardyBoard => {
  const found = boards[index]
  if (found === undefined) throw new Error(`no board ${index}`)
  return found
}

describe('csvBoardImporter: valid files', () => {
  it('builds three boards', () => {
    const boards = importRows(validRows())
    expect(boards.map((b) => b.round)).toEqual(['openpardy', 'doubleOpenpardy', 'finalOpenpardy'])
    expect(boards.map((b) => b.title)).toEqual([
      'Test Game - Openpardy',
      'Test Game - Double Openpardy',
      'Test Game - Final Openpardy',
    ])
    const [single, double, final] = [board(boards, 0), board(boards, 1), board(boards, 2)]
    expect(single.categories).toHaveLength(6)
    expect(double.categories).toHaveLength(6)
    expect(single.categories[0]?.title).toBe('single cat 1')
    expect(single.categories[0]?.questions.map((q) => q.value)).toEqual([200, 400, 600, 800, 1000])
    expect(double.categories[5]?.questions.map((q) => q.value)).toEqual([
      400, 800, 1200, 1600, 2000,
    ])
    expect(single.categories[2]?.questions[1]?.clue).toBe('Clue single 3 400')
    expect(single.categories[2]?.questions[1]?.response).toBe('Answer 3 400')
    expect(final.categories).toHaveLength(1)
    expect(final.categories[0]?.title).toBe('Final Cat')
    expect(final.categories[0]?.questions.map((q) => q.value)).toEqual([0])
    expect(final.categories[0]?.questions[0]?.clue).toBe('Final clue')
  })

  it('ignores row order and sorts values', () => {
    const rows = validRows()
    const reordered = [row(rows, 0), ...rows.slice(1).reverse()]
    const single = board(importRows(reordered), 0)
    expect(single.categories[0]?.title).toBe('single cat 6')
    expect(single.categories[0]?.questions.map((q) => q.value)).toEqual([200, 400, 600, 800, 1000])
  })

  it('reads Daily Double flags', () => {
    const rows = validRows()
    row(rows, 1)[5] = 'YES'
    row(rows, 2)[5] = 'true'
    row(rows, 3)[5] = '1'
    row(rows, 4)[5] = ''
    const questions = board(importRows(rows), 0).categories[0]?.questions ?? []
    expect(questions.map((q) => q.isDailyDouble)).toEqual([true, true, true, false, false])
  })

  it('reads case-insensitive headers in any order', () => {
    const rows = validRows().map((r) => [
      r[5] ?? '',
      r[3] ?? '',
      r[4] ?? '',
      r[0] ?? '',
      r[2] ?? '',
      r[1] ?? '',
    ])
    rows[0] = ['Daily_Double', ' QUESTION ', 'Answer', 'Round', 'Value', 'Category']
    expect(board(importRows(rows), 0).categories[0]?.questions[0]?.clue).toBe('Clue single 1 200')
  })

  it('ignores extra columns and blank rows', () => {
    const rows = validRows().map((r) => [...r, ''])
    row(rows, 0)[6] = 'notes'
    rows.splice(5, 0, ['', '', '', '', '', '', ''])
    rows.push(Array<string>(7).fill(''))
    expect(() => importRows(rows)).not.toThrow()
  })

  it('reads quoted commas and newlines in cells', () => {
    const rows = validRows()
    row(rows, 1)[3] = 'Line one, with a comma\nLine "two"'
    expect(board(importRows(rows), 0).categories[0]?.questions[0]?.clue).toBe(
      'Line one, with a comma\nLine "two"',
    )
  })

  it('reads a BOM and non-English text', () => {
    const rows = validRows()
    for (let index = 1; index <= 5; index++) row(rows, index)[1] = 'Géographie'
    row(rows, 2)[1] = 'géographie' // same category, matched case-insensitively
    row(rows, 1)[3] = '日本の首都は？'
    row(rows, 1)[4] = '¿Qué es Tokio?'
    const data = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8(writeCsv(rows))])
    const single = board(importCsvBoards(data, 'Jeu', deps()), 0)
    expect(single.categories[0]?.title).toBe('Géographie')
    expect(single.categories[0]?.questions[0]?.clue).toBe('日本の首都は？')
    expect(single.categories[0]?.questions[0]?.response).toBe('¿Qué es Tokio?')
  })

  it('accepts dollar and thousands formatted values', () => {
    const rows = validRows()
    row(rows, 5)[2] = '$1,000'
    expect(() => importRows(rows)).not.toThrow()
  })

  it('imports the template cleanly', () => {
    const boards = importCsvBoards(csvTemplateBytes(deps()), 'Template', deps())
    expect(boards).toHaveLength(3)
    expect(board(boards, 0).categories.map((c) => c.title)).toEqual(
      [1, 2, 3, 4, 5, 6].map((n) => BoardDefaults.categoryTitle(n, t)),
    )
    expect(board(boards, 2).categories[0]?.title).toBe(BoardDefaults.finalCategory(t))
    const dailyDoubles = (b: OpenpardyBoard): number =>
      b.categories.flatMap((c) => c.questions).filter((q) => q.isDailyDouble).length
    expect(dailyDoubles(board(boards, 0))).toBe(1)
    expect(dailyDoubles(board(boards, 1))).toBe(2)
  })

  it("matches the editor's defaults", () => {
    const boards = importCsvBoards(csvTemplateBytes(deps()), 'Template', deps())
    const editor = makeBoards(BoardDefaults.makeDraft(deps()), deps())
    const clues = (b: OpenpardyBoard | undefined) =>
      b?.categories.map((c) => c.questions.map((q) => q.clue))
    const flags = (b: OpenpardyBoard | undefined) =>
      b?.categories.map((c) => c.questions.map((q) => q.isDailyDouble))
    expect(clues(boards[0])).toEqual(clues(editor[0]))
    expect(flags(boards[1])).toEqual(flags(editor[1]))
  })

  it('warns about every default cell in an untouched template', () => {
    const warnings = defaultTextWarnings(csvTemplateBytes(deps()), t)
    // 12 categories (once each) + 60 clues + 60 answers + 3 final cells.
    expect(warnings).toHaveLength(12 + 60 + 60 + 3)
    expect(warnings.every((w) => w.issue.kind === 'defaultText')).toBe(true)
    // Row 2 is the first clue of the first category.
    expect(warnings.slice(0, 3).map((w) => [w.row, w.column])).toEqual([
      [2, 'category'],
      [2, 'question'],
      [2, 'answer'],
    ])
    const [first] = warnings
    expect(first && csvIssueLocation(first, t)).toBeDefined()
    expect(first && csvIssueMessage(first, t)).not.toBe('')
  })

  it('does not warn about edited cells', () => {
    const rows = csvTemplateRows(deps())
    row(rows, 1)[3] = 'A real clue' // row 2: question
    row(rows, 1)[1] = 'Science' // row 2: category title
    const warnings = defaultTextWarnings(utf8(writeCsv(rows)), t)
    expect(warnings.some((w) => w.row === 2 && w.column === 'question')).toBe(false)
    expect(warnings.some((w) => w.row === 2 && w.column === 'answer')).toBe(true)
  })

  it('has no warnings for a file without default text', () => {
    expect(defaultTextWarnings(utf8(writeCsv(validRows())), t)).toEqual([])
  })

  it('reopens as JSON after saving', () => {
    const boards = importRows(validRows())
    const json = encodeBoardFileJson(boards, undefined)
    expect(json.startsWith('{')).toBe(true)
    expect(decodeGameJson(json).boards).toEqual(boards)
  })
})

describe('csvBoardImporter: file-level errors', () => {
  it('reports an empty file', () => {
    expect(issuesOf(new Uint8Array())).toEqual([issue(undefined, undefined, { kind: 'emptyFile' })])
    expect(issuesOf(utf8('\n\n'))).toEqual([issue(undefined, undefined, { kind: 'emptyFile' })])
  })

  it('reports a file that is not UTF-8', () => {
    expect(issuesOf(new Uint8Array([0x72, 0xff, 0x0a]))).toEqual([
      issue(undefined, undefined, { kind: 'notUTF8' }),
    ])
  })

  it('reports an unclosed quote', () => {
    const text = writeCsv(validRows()) + 'single,"never closed\n'
    expect(issuesOf(utf8(text))).toEqual([issue(63, undefined, { kind: 'unclosedQuote' })])
  })

  it('reports missing and duplicate columns', () => {
    const rows = validRows()
    rows[0] = ['round', 'category', 'category', 'question', 'notes', 'daily_double']
    expect(issuesOf(rows)).toEqual([
      issue(1, 'category', { kind: 'duplicateColumn' }),
      issue(1, 'value', { kind: 'missingColumn' }),
      issue(1, 'answer', { kind: 'missingColumn' }),
    ])
  })
})

describe('csvBoardImporter: cell errors', () => {
  it('reports empty cells with row and column', () => {
    const rows = validRows()
    row(rows, 3)[3] = '  '
    row(rows, 3)[4] = ''
    expect(issuesOf(rows)).toEqual([
      issue(4, 'question', { kind: 'emptyCell' }),
      issue(4, 'answer', { kind: 'emptyCell' }),
    ])
  })

  it('reports bad values', () => {
    const rows = validRows()
    row(rows, 1)[2] = 'two hundred' // row 2: single cat 1, 200
    row(rows, 7)[2] = '300' // row 8: single cat 2, 400 → not allowed
    row(rows, 11)[5] = 'maybe' // row 12: single cat 3, 200
    row(rows, 31)[0] = 'triple' // row 32: first double row
    const found = issuesOf(rows)
    expect(found).toContainEqual(issue(2, 'value', { kind: 'notANumber', text: 'two hundred' }))
    expect(found).toContainEqual(
      issue(8, 'value', {
        kind: 'valueNotAllowed',
        value: 300,
        allowed: [200, 400, 600, 800, 1000],
      }),
    )
    expect(found).toContainEqual(
      issue(12, 'daily_double', { kind: 'badDailyDouble', text: 'maybe' }),
    )
    expect(found).toContainEqual(issue(32, 'round', { kind: 'unknownRound', text: 'triple' }))
    expect(found).toContainEqual(
      issue(33, 'value', { kind: 'missingValues', category: 'double cat 1', values: [400] }),
    )
    // The clues those cells belonged to are now missing from their categories.
    expect(found).toContainEqual(
      issue(2, 'value', { kind: 'missingValues', category: 'single cat 1', values: [200] }),
    )
    expect(found).toContainEqual(
      issue(7, 'value', { kind: 'missingValues', category: 'single cat 2', values: [400] }),
    )
  })

  it('reports a duplicate value in a category', () => {
    const rows = validRows()
    row(rows, 2)[2] = '200' // row 3: single cat 1 now has two 200s and no 400
    expect(issuesOf(rows)).toEqual([
      issue(2, 'value', { kind: 'missingValues', category: 'single cat 1', values: [400] }),
      issue(3, 'value', { kind: 'duplicateValue', value: 200 }),
    ])
  })

  it('reports the wrong number of categories', () => {
    const rows = validRows().filter((r) => r[1] !== 'double cat 6')
    expect(issuesOf(rows)).toEqual([
      issue(32, 'category', { kind: 'wrongCategoryCount', round: 'double', found: 5, expected: 6 }),
    ])
  })

  it('reports a seventh category', () => {
    const rows = validRows()
    rows.splice(31, 0, ['single', 'Bonus', '200', 'q', 'a', ''])
    const found = issuesOf(rows)
    expect(found).toContainEqual(
      issue(2, 'category', { kind: 'wrongCategoryCount', round: 'single', found: 7, expected: 6 }),
    )
    expect(found).toContainEqual(
      issue(32, 'value', {
        kind: 'missingValues',
        category: 'Bonus',
        values: [400, 600, 800, 1000],
      }),
    )
  })

  it('reports missing rounds', () => {
    const rows = validRows().filter((r) => r[0] !== 'double' && r[0] !== 'final')
    expect(issuesOf(rows)).toEqual([
      issue(31, 'round', { kind: 'missingRound', round: 'double' }),
      issue(31, 'round', { kind: 'missingRound', round: 'final' }),
    ])
  })

  it('reports more than one final', () => {
    const rows = validRows()
    rows.push(['Final', 'Another', '', 'q', 'a', ''])
    expect(issuesOf(rows)).toEqual([issue(63, 'round', { kind: 'duplicateFinal' })])
  })

  it('reports a final with a value or Daily Double', () => {
    const rows = validRows()
    row(rows, 61)[2] = '500'
    row(rows, 61)[5] = 'yes'
    expect(issuesOf(rows)).toEqual([
      issue(62, 'value', { kind: 'finalHasValue' }),
      issue(62, 'daily_double', { kind: 'finalIsDailyDouble' }),
    ])
  })

  it('reports extra cells beyond the header', () => {
    const rows = validRows()
    row(rows, 10).push('stray')
    expect(issuesOf(rows)).toEqual([issue(11, undefined, { kind: 'extraCells' })])
  })

  it('reports all errors, not just the first', () => {
    const rows = validRows()
    row(rows, 1)[3] = ''
    row(rows, 20)[4] = ''
    row(rows, 40)[2] = 'abc'
    row(rows, 61)[5] = 'yes'
    expect(issuesOf(rows)).toEqual([
      issue(2, 'question', { kind: 'emptyCell' }),
      issue(21, 'answer', { kind: 'emptyCell' }),
      issue(37, 'value', { kind: 'missingValues', category: 'double cat 2', values: [2000] }),
      issue(41, 'value', { kind: 'notANumber', text: 'abc' }),
      issue(62, 'daily_double', { kind: 'finalIsDailyDouble' }),
    ])
  })

  it('gives issues localized messages and locations', () => {
    const sample = issue(4, 'question', { kind: 'emptyCell' })
    expect(csvIssueMessage(sample, t)).toBe("This cell can't be empty.")
    expect(csvIssueLocation(sample, t)).toBe('Row 4, column “question”')
    expect(csvIssueLocation(issue(undefined, undefined, { kind: 'emptyFile' }), t)).toBeUndefined()
    expect(
      csvIssueMessage(
        issue(8, 'value', { kind: 'valueNotAllowed', value: 300, allowed: [200, 400, 600] }),
        t,
      ),
    ).toBe("300 isn't a value in this round. Use 200, 400, and 600.")
  })
})
