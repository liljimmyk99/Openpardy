// CSV import problems in the user's language (Macpardy `CSVBoardImporter+Messages`).

import { formatList } from '../board/boardLoadReport'
import type { Translate } from '../i18n/translator'
import type { CsvIssue } from './csvBoardImporter'

/** Where the problem is, e.g. "Row 4, column “question”". Undefined for whole-file problems. */
export function csvIssueLocation(item: CsvIssue, t: Translate): string | undefined {
  const { row, column } = item
  if (row !== undefined && column !== undefined) {
    return t('csv.error.location.row_column', [row, column])
  }
  if (row !== undefined) return t('csv.error.location.row', [row])
  if (column !== undefined) return t('csv.error.location.column', [column])
  return undefined
}

/** What's wrong, in the user's language. */
export function csvIssueMessage(item: CsvIssue, t: Translate): string {
  const kind = item.issue
  switch (kind.kind) {
    case 'emptyFile':
      return t('csv.error.empty_file')
    case 'notUTF8':
      return t('csv.error.not_utf8')
    case 'unclosedQuote':
      return t('csv.error.unclosed_quote')
    case 'textAfterQuote':
      return t('csv.error.text_after_quote')
    case 'missingColumn':
      return t('csv.error.missing_column')
    case 'duplicateColumn':
      return t('csv.error.duplicate_column')
    case 'extraCells':
      return t('csv.error.extra_cells')
    case 'emptyCell':
      return t('csv.error.empty_cell')
    case 'unknownRound':
      return t('csv.error.unknown_round', [kind.text])
    case 'notANumber':
      return t('csv.error.not_a_number', [kind.text])
    case 'valueNotAllowed':
      return t('csv.error.value_not_allowed', [kind.value, formatList(kind.allowed)])
    case 'duplicateValue':
      return t('csv.error.duplicate_value', [kind.value])
    case 'badDailyDouble':
      return t('csv.error.bad_daily_double', [kind.text])
    case 'missingValues':
      return t('csv.error.missing_values', [kind.category, formatList(kind.values)])
    case 'wrongCategoryCount':
      return t('csv.error.wrong_category_count', [kind.round, kind.found, kind.expected])
    case 'missingRound':
      return t('csv.error.missing_round', [kind.round])
    case 'duplicateFinal':
      return t('csv.error.duplicate_final')
    case 'finalHasValue':
      return t('csv.error.final_has_value')
    case 'finalIsDailyDouble':
      return t('csv.error.final_is_daily_double')
    case 'defaultText':
      return t('csv.warning.default_text')
  }
}
