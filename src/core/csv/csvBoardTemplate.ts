// The CSV a user downloads to start a game in a spreadsheet (Macpardy `CSVBoardTemplate`).
// It's a complete, importable game built from `BoardDefaults`, the same content a new game in
// the editor starts with: both rounds, their Daily Doubles, and one Final row. The user
// replaces the text and uploads it.

import type { Translate } from '../i18n/translator'
import * as BoardDefaults from '../model/boardDefaults'
import type { IdGenerator } from '../util/ids'
import { CSV_COLUMNS, type CsvRoundName } from './csvBoardImporter'
import { writeCsv } from './csvParser'

export const CSV_TEMPLATE_FILE_NAME = 'openpardy-template.csv'

interface TemplateDeps {
  readonly t: Translate
  readonly newId: IdGenerator
}

export function csvTemplateRows(deps: TemplateDeps): string[][] {
  const rows: string[][] = [[...CSV_COLUMNS]]
  const rounds: [BoardDefaults.DefaultRound, CsvRoundName][] = [
    [1, 'single'],
    [2, 'double'],
  ]
  for (const [roundNumber, roundName] of rounds) {
    for (const category of BoardDefaults.makeCategories(roundNumber, deps)) {
      for (const question of category.questions) {
        rows.push([
          roundName,
          category.title,
          String(question.value),
          question.clue,
          question.response,
          question.isDailyDouble ? 'yes' : 'no',
        ])
      }
    }
  }
  rows.push([
    'final',
    BoardDefaults.finalCategory(deps.t),
    '',
    BoardDefaults.finalClue(deps.t),
    BoardDefaults.finalAnswer(deps.t),
    '',
  ])
  return rows
}

/** UTF-8 with a byte-order mark, so Excel reads non-English text correctly. */
export function csvTemplateBytes(deps: TemplateDeps): Uint8Array {
  const body = new TextEncoder().encode(writeCsv(csvTemplateRows(deps)))
  const out = new Uint8Array(body.length + 3)
  out.set([0xef, 0xbb, 0xbf])
  out.set(body, 3)
  return out
}
