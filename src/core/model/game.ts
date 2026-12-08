import type { OpenpardyBoard } from './board'
import type { Team } from './team'

export interface Game {
  readonly rounds: readonly OpenpardyBoard[]
  readonly currentRound: number
  readonly teams: readonly Team[]
}

/** The board being played, or undefined when `currentRound` is out of range. */
export function currentBoard(game: Game): OpenpardyBoard | undefined {
  return game.rounds[game.currentRound]
}
