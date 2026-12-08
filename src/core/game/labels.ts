// Safe one-line labels for log lines: positions, titles, team names and scores, never clue or
// response text.

import type { Game } from '../model/game'
import type { Question } from '../model/question'
import { describeRound } from '../model/round'

/** "Team 2 'Blue'", "none", or "removed team". */
export function teamLabel(game: Game, teamId: string | undefined): string {
  if (teamId === undefined) return 'none'
  const index = game.teams.findIndex((team) => team.id === teamId)
  const team = game.teams[index]
  return team ? `Team ${index + 1} '${team.name}'` : 'removed team'
}

/** "R1 · 'Rivers' · $400 (C1 row 2)", found on the board. */
export function clueLabel(
  game: Game,
  question: Question | undefined,
  currentCategoryTitle: string | undefined,
): string {
  if (!question) return 'none'
  for (const board of game.rounds) {
    for (const [column, category] of board.categories.entries()) {
      const row = category.questions.findIndex((candidate) => candidate.id === question.id)
      if (row === -1) continue
      const dd = question.isDailyDouble ? ' · Daily Double' : ''
      return `${describeRound(board.round)} · '${category.title}' · $${question.value}${dd} (C${column + 1} row ${row + 1})`
    }
  }
  return `Final · '${currentCategoryTitle ?? '?'}' (placeholder clue)`
}

/** "2 R2 'Double Trouble'", or the 1-based number when out of range. */
export function roundLabel(game: Game, index: number): string {
  const board = game.rounds[index]
  if (!board) return `${index + 1}`
  return `${index + 1} ${describeRound(board.round)} '${board.title}'`
}

/** "Team 1 'Red' $400, Team 2 'Blue' $0". */
export function scoreSummary(game: Game): string {
  return game.teams
    .map((team, index) => `Team ${index + 1} '${team.name}' $${team.score}`)
    .join(', ')
}
