// Port of Macpardy's BoardNavigatorTests.
import { describe, expect, it } from 'vitest'
import { sequentialIds } from '../util/ids'
import type { OpenpardyBoard } from './board'
import {
  describePosition,
  firstOpenTile,
  moveHighlight,
  type BoardPosition,
} from './boardNavigator'
import { makeQuestion } from './question'

const at = (column: number, row: number): BoardPosition => ({ column, row })

/** A board of `columns` × `rows` clues with the given tiles already played. */
function board({ columns = 3, rows = 4, played = [] as BoardPosition[] } = {}): OpenpardyBoard {
  const newId = sequentialIds()
  return {
    id: newId(),
    title: 'Test',
    round: 'openpardy',
    categories: Array.from({ length: columns }, (_, column) => ({
      id: newId(),
      title: `C${column}`,
      questions: Array.from({ length: rows }, (_, row) =>
        makeQuestion({
          id: newId(),
          value: (row + 1) * 200,
          clue: 'clue',
          response: 'response',
          hasBeenPlayed: played.some((p) => p.column === column && p.row === row),
        }),
      ),
    })),
  }
}

describe('BoardNavigatorTests', () => {
  it('first press picks the top-left open tile', () => {
    expect(moveHighlight(undefined, 'down', board())).toEqual(at(0, 0))
    const played = board({ played: [at(0, 0)] })
    expect(moveHighlight(undefined, 'left', played)).toEqual(at(1, 0))
  })

  it('first open tile reads across rows before down', () => {
    const played = board({ played: [at(0, 0), at(1, 0), at(2, 0)] })
    expect(firstOpenTile(played)).toEqual(at(0, 1))
  })

  it('moves one step in each direction', () => {
    const b = board()
    expect(moveHighlight(at(1, 1), 'up', b)).toEqual(at(1, 0))
    expect(moveHighlight(at(1, 1), 'down', b)).toEqual(at(1, 2))
    expect(moveHighlight(at(1, 1), 'left', b)).toEqual(at(0, 1))
    expect(moveHighlight(at(1, 1), 'right', b)).toEqual(at(2, 1))
  })

  it('stays put at the edges', () => {
    const b = board()
    expect(moveHighlight(at(0, 0), 'up', b)).toEqual(at(0, 0))
    expect(moveHighlight(at(0, 0), 'left', b)).toEqual(at(0, 0))
    expect(moveHighlight(at(2, 3), 'down', b)).toEqual(at(2, 3))
    expect(moveHighlight(at(2, 3), 'right', b)).toEqual(at(2, 3))
  })

  it('skips played tiles in a column', () => {
    const b = board({ played: [at(0, 1), at(0, 2)] })
    expect(moveHighlight(at(0, 0), 'down', b)).toEqual(at(0, 3))
    expect(moveHighlight(at(0, 3), 'up', b)).toEqual(at(0, 0))
  })

  it('skips fully played columns', () => {
    const b = board({ played: [at(1, 0), at(1, 1), at(1, 2), at(1, 3)] })
    expect(moveHighlight(at(0, 2), 'right', b)).toEqual(at(2, 2))
    expect(moveHighlight(at(2, 2), 'left', b)).toEqual(at(0, 2))
  })

  it('sideways picks the closest open row, preferring the upper one', () => {
    // Row 1 of column 1 is played, so rows 0 and 2 tie one step away.
    const b = board({ played: [at(1, 1)] })
    expect(moveHighlight(at(0, 1), 'right', b)).toEqual(at(1, 0))
  })

  it('from a played tile moves on or falls back to the nearest open tile', () => {
    // After a clue is played the highlight sits on its (now blank) tile.
    const b = board({ played: [at(0, 0), at(1, 0)] })
    expect(moveHighlight(at(0, 0), 'down', b)).toEqual(at(0, 1))
    // Nowhere to go up, so the nearest open tile.
    expect(moveHighlight(at(0, 0), 'up', b)).toEqual(at(0, 1))
  })

  it('out of range position starts again', () => {
    expect(moveHighlight(at(5, 5), 'up', board({ columns: 2, rows: 2 }))).toEqual(at(0, 0))
  })

  it('undefined when every tile is played', () => {
    const all = [at(0, 0), at(0, 1), at(1, 0), at(1, 1)]
    const b = board({ columns: 2, rows: 2, played: all })
    expect(moveHighlight(undefined, 'down', b)).toBeUndefined()
    expect(moveHighlight(at(0, 0), 'right', b)).toBeUndefined()
  })

  it('handles columns of different heights', () => {
    const b = board({ columns: 2, rows: 4 })
    const [first, second] = b.categories
    if (!first || !second) throw new Error('board has two columns')
    const uneven: OpenpardyBoard = {
      ...b,
      categories: [first, { ...second, questions: second.questions.slice(0, 2) }],
    }
    expect(moveHighlight(at(0, 3), 'right', uneven)).toEqual(at(1, 1))
  })

  it('describes a position 1-based', () => {
    expect(describePosition(at(2, 0))).toBe('C3 row 1')
  })
})
