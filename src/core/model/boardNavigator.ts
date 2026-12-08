// Moves the board highlight with the arrow keys. Played tiles are skipped, so the highlight
// only ever lands on a clue the host can open.

import type { LogDescribable } from '../logging/verbose'
import type { OpenpardyBoard } from './board'
import type { Question } from './question'

/** A tile on the board: the category's column and the clue's row in it. */
export interface BoardPosition {
  readonly column: number
  readonly row: number
}

export type BoardDirection = 'up' | 'down' | 'left' | 'right'

export function samePosition(a: BoardPosition | undefined, b: BoardPosition | undefined): boolean {
  return a?.column === b?.column && a?.row === b?.row
}

/** "C3 row 2", 1-based. */
export function describePosition(position: BoardPosition): string {
  return `C${position.column + 1} row ${position.row + 1}`
}

export function positionLabel(position: BoardPosition | undefined): LogDescribable | undefined {
  return position && { logDescription: describePosition(position) }
}

export function questionAt(position: BoardPosition, board: OpenpardyBoard): Question | undefined {
  return board.categories[position.column]?.questions[position.row]
}

export function isOpen(position: BoardPosition, board: OpenpardyBoard): boolean {
  const question = questionAt(position, board)
  return question !== undefined && !question.hasBeenPlayed
}

function openTiles(board: OpenpardyBoard): BoardPosition[] {
  return board.categories
    .flatMap((category, column) => category.questions.map((_, row) => ({ column, row })))
    .filter((position) => isOpen(position, board))
}

/** Lexicographic comparison of number tuples. */
function compareTuples(a: readonly number[], b: readonly number[]): number {
  for (let index = 0; index < a.length; index++) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

function minBy<T>(items: readonly T[], key: (item: T) => readonly number[]): T | undefined {
  let best: T | undefined
  for (const item of items) {
    if (best === undefined || compareTuples(key(item), key(best)) < 0) best = item
  }
  return best
}

/** The top-left open tile, reading across each row in turn. */
export function firstOpenTile(board: OpenpardyBoard): BoardPosition | undefined {
  return minBy(openTiles(board), (tile) => [tile.row, tile.column])
}

/** The open tile in `column` nearest to `row`; the upper one wins a tie. */
function closestOpenRow(
  column: number,
  row: number,
  board: OpenpardyBoard,
): BoardPosition | undefined {
  const tiles = (board.categories[column]?.questions ?? [])
    .map((_, index) => ({ column, row: index }))
    .filter((position) => isOpen(position, board))
  return minBy(tiles, (tile) => [Math.abs(tile.row - row), tile.row])
}

function nearestOpenTile(
  position: BoardPosition,
  board: OpenpardyBoard,
): BoardPosition | undefined {
  const distance = (tile: BoardPosition) =>
    Math.abs(tile.column - position.column) + Math.abs(tile.row - position.row)
  return minBy(openTiles(board), (tile) => [distance(tile), tile.row, tile.column])
}

function target(
  position: BoardPosition,
  direction: BoardDirection,
  board: OpenpardyBoard,
): BoardPosition | undefined {
  switch (direction) {
    case 'up':
      for (let row = position.row - 1; row >= 0; row--) {
        const candidate = { column: position.column, row }
        if (isOpen(candidate, board)) return candidate
      }
      return undefined
    case 'down': {
      const rowCount = board.categories[position.column]?.questions.length ?? 0
      for (let row = position.row + 1; row < rowCount; row++) {
        const candidate = { column: position.column, row }
        if (isOpen(candidate, board)) return candidate
      }
      return undefined
    }
    case 'left':
      for (let column = position.column - 1; column >= 0; column--) {
        const candidate = closestOpenRow(column, position.row, board)
        if (candidate) return candidate
      }
      return undefined
    case 'right':
      for (let column = position.column + 1; column < board.categories.length; column++) {
        const candidate = closestOpenRow(column, position.row, board)
        if (candidate) return candidate
      }
      return undefined
  }
}

/**
 * Where the highlight goes after an arrow press from `position`.
 *
 * With nothing highlighted yet, the first open tile is picked. Up and down stay in the column;
 * left and right go to the nearest column with an open tile, on the open row closest to the
 * current one. When there's nowhere to go the highlight stays, unless it's on a played tile,
 * in which case it moves to the nearest open one. Undefined only when every tile is played.
 */
export function moveHighlight(
  position: BoardPosition | undefined,
  direction: BoardDirection,
  board: OpenpardyBoard,
): BoardPosition | undefined {
  if (!position || questionAt(position, board) === undefined) return firstOpenTile(board)
  return (
    target(position, direction, board) ??
    (isOpen(position, board) ? position : nearestOpenTile(position, board))
  )
}
