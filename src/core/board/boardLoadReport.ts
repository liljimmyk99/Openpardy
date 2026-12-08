// A board file that couldn't be opened, ready to show (Macpardy `BoardLoader+Messages`):
// every problem with where it is and what's wrong, in the user's language.

import { csvIssueLocation, csvIssueMessage } from '../csv/csvIssueMessages'
import type { Translate } from '../i18n/translator'
import { ROUND_DISPLAY_NAME_KEY, type RoundKind } from '../model/round'
import { CATEGORIES_PER_ROUND, CLUES_PER_CATEGORY, type ShapeError } from './boardDraft'
import { BOARD_FILE_NAME } from './boardFile'
import type { JSONProblem, LoadError, PackageError } from './boardLoadErrors'

export interface BoardLoadProblem {
  /** Where the problem is, when it's in a particular place. */
  readonly location: string | undefined
  readonly message: string
}

export interface BoardLoadReport {
  readonly fileName: string
  readonly problems: readonly BoardLoadProblem[]
}

/** "200, 400, and 600", in the user's language. */
export function formatList(values: readonly number[]): string {
  return new Intl.ListFormat('en', { type: 'conjunction' }).format(values.map(String))
}

const roundName = (round: RoundKind, t: Translate): string => t(ROUND_DISPLAY_NAME_KEY[round])

export function jsonProblemDisplay(
  problem: JSONProblem,
  inPackage: boolean,
  t: Translate,
): BoardLoadProblem {
  const location =
    problem.path !== undefined
      ? t(inPackage ? 'board_load.location.package_field' : 'board_load.location.field', [
          problem.path,
        ])
      : inPackage
        ? BOARD_FILE_NAME
        : undefined
  const message = {
    notJSON: t('board_load.error.not_json'),
    missingField: t('board_load.error.missing_field'),
    wrongType: t('board_load.error.wrong_type'),
    nullValue: t('board_load.error.null_value'),
    invalidValue: t('board_load.error.invalid_value'),
  }[problem.kind]
  return { location, message }
}

export function packageErrorMessage(error: PackageError, t: Translate): string {
  switch (error) {
    case 'missingBoardFile':
      return t('board_load.error.package.missing_board')
    case 'archiveUnreadable':
    case 'archiveWriteFailed':
      return t('board_load.error.package.unreadable')
  }
}

export function shapeProblem(error: ShapeError, t: Translate): BoardLoadProblem {
  switch (error.kind) {
    case 'missingRound':
      return {
        location: undefined,
        message: t('board_load.error.missing_round', [roundName(error.round, t)]),
      }
    case 'duplicateRound':
      return {
        location: undefined,
        message: t('board_load.error.duplicate_round', [roundName(error.round, t)]),
      }
    case 'wrongCategoryCount':
      return {
        location: t('board_load.location.round', [roundName(error.round, t)]),
        message: t('board_load.error.wrong_category_count', [
          error.found,
          CATEGORIES_PER_ROUND,
          CLUES_PER_CATEGORY,
        ]),
      }
    case 'wrongClueCount':
      return {
        location: t('board_load.location.round_category', [
          roundName(error.round, t),
          error.category,
        ]),
        message: t('board_load.error.wrong_clue_count', [
          error.found,
          CLUES_PER_CATEGORY,
          CATEGORIES_PER_ROUND,
        ]),
      }
    case 'mismatchedValues':
      return {
        location: t('board_load.location.round_category', [
          roundName(error.round, t),
          error.category,
        ]),
        message: t('board_load.error.mismatched_values', [
          formatList(error.found),
          formatList(error.expected),
        ]),
      }
    case 'finalShape':
      return {
        location: t('board_load.location.round', [roundName('finalOpenpardy', t)]),
        message: t('board_load.error.final_shape', [error.categories, error.questions]),
      }
  }
}

/** Every problem in `error`. CSV files can have several; everything else has one. */
export function loadProblems(error: LoadError, t: Translate): BoardLoadProblem[] {
  switch (error.kind) {
    case 'unsupportedFileType':
      return [
        {
          location: undefined,
          message: t('board_load.error.unsupported_type', [error.fileExtension]),
        },
      ]
    case 'unreadable':
      return [{ location: undefined, message: t('board_load.error.unreadable', [error.detail]) }]
    case 'csv':
      return error.issues.map((issue) => ({
        location: csvIssueLocation(issue, t),
        message: csvIssueMessage(issue, t),
      }))
    case 'json':
      return [jsonProblemDisplay(error.problem, error.inPackage, t)]
    case 'package':
      return [{ location: undefined, message: packageErrorMessage(error.error, t) }]
    case 'newerFormat':
      return [
        {
          location: undefined,
          message: t('board_load.error.package.newer_format', [error.version]),
        },
      ]
    case 'shape':
      return [shapeProblem(error.error, t)]
  }
}

export function makeBoardLoadReport(
  fileName: string,
  error: LoadError,
  t: Translate,
): BoardLoadReport {
  return { fileName, problems: loadProblems(error, t) }
}
