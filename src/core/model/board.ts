import type { Category } from './category'
import type { RoundKind } from './round'

/** One round's board: its categories of clues. (Macpardy's `MacpardyBoard`.) */
export interface OpenpardyBoard {
  readonly id: string
  readonly title: string
  readonly round: RoundKind
  readonly categories: readonly Category[]
}
