// Board load errors as the windows show them: translated problem lines.

import { BoardLoadError } from '../../core/board/boardLoadErrors'
import { makeBoardLoadReport } from '../../core/board/boardLoadReport'
import type { LoadProblemItem } from '../../shared/ipc'
import { t } from '../i18n'

export const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/** The problems to list for a file that failed to load. */
export function loadProblemItems(fileName: string, error: unknown): LoadProblemItem[] {
  if (error instanceof BoardLoadError) {
    return makeBoardLoadReport(fileName, error.error, t).problems.map((problem) =>
      problem.location === undefined
        ? { message: problem.message }
        : { location: problem.location, message: problem.message },
    )
  }
  return [{ message: t('board_load.error.unreadable', [errorText(error)]) }]
}
