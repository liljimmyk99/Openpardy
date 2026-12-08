// Derived values for the Control window's game screens (Macpardy `ControlView+Extension`,
// `DailyDoubleControlView+Extension`). Pure, so they're unit-tested without a DOM.
import type { GameStoreState } from '../../../../core/game/gameStore'
import type { TranslationKey } from '../../../../core/i18n/translator'
import type { OpenpardyBoard } from '../../../../core/model/board'
import { currentBoard } from '../../../../core/model/game'
import type { GamePhase } from '../../../../core/model/phase'
import type { Team } from '../../../../core/model/team'
import { t } from '../../../i18n/t'

export function navTitleKey(phase: GamePhase): TranslationKey {
  switch (phase) {
    case 'setup':
      return 'control.nav_title.setup'
    case 'board':
      return 'control.nav_title.board'
    case 'question':
    case 'answer':
      return 'control.nav_title.question'
    case 'dailyDouble':
      return 'control.nav_title.daily_double'
    case 'finalOpenpardyCategory':
      return 'control.nav_title.final_openpardy_category'
    case 'finalOpenpardyQuestion':
    case 'finalOpenpardyAnswer':
      return 'control.nav_title.final_openpardy_question'
  }
}

/** Clues not played yet on a board. */
export function unplayedCount(board: OpenpardyBoard | undefined): number {
  if (!board) return 0
  return board.categories.reduce(
    (count, category) => count + category.questions.filter((q) => !q.hasBeenPlayed).length,
    0,
  )
}

/** The toolbar's title: the board title, or the phase when the board has none. */
export function navTitle(state: GameStoreState): string {
  const title = currentBoard(state.game)?.title ?? ''
  return title === '' ? t(navTitleKey(state.phase)) : title
}

/** The toolbar's subtitle: round progress on the board, the clue on a question. */
export function navSubtitle(state: GameStoreState): string {
  const category = state.currentCategoryTitle ?? ''
  switch (state.phase) {
    case 'board':
      return t('control.subtitle.board', [
        state.game.currentRound + 1,
        state.game.rounds.length,
        unplayedCount(currentBoard(state.game)),
      ])
    case 'question':
    case 'answer':
      return state.dailyDoubleTeamId !== undefined
        ? t('control.subtitle.daily_double', [category, state.dailyDoubleWager])
        : t('control.subtitle.question', [category, state.currentQuestion?.value ?? 0])
    default:
      return t(navTitleKey(state.phase))
  }
}

/** What the score strip under the Control screens offers (Macpardy `TeamScoreStripMode`). */
export type TeamStripMode =
  | { readonly kind: 'manual' }
  | {
      readonly kind: 'clue'
      readonly amount: number
      readonly dailyDoubleTeamId: string | undefined
    }
  | { readonly kind: 'readOnly' }

export function teamStripMode(state: GameStoreState): TeamStripMode | undefined {
  switch (state.phase) {
    case 'board':
      return { kind: 'manual' }
    case 'question':
    case 'answer':
      return {
        kind: 'clue',
        amount:
          state.dailyDoubleTeamId !== undefined
            ? state.dailyDoubleWager
            : (state.currentQuestion?.value ?? 0),
        dailyDoubleTeamId: state.dailyDoubleTeamId,
      }
    case 'dailyDouble':
    case 'finalOpenpardyCategory':
      return { kind: 'readOnly' }
    case 'setup':
    case 'finalOpenpardyQuestion':
    case 'finalOpenpardyAnswer':
      return undefined
  }
}

/** The most a team can bet on a Daily Double: its score, or the round's top value if more. */
export function dailyDoubleMaxWager(
  team: Team | undefined,
  board: OpenpardyBoard | undefined,
): number {
  if (!team) return 1000
  const roundMax = board?.round === 'doubleOpenpardy' ? 2000 : 1000
  return Math.max(team.score, roundMax)
}

/** The typed wager, or `fallback` when it isn't a whole number. */
export function parseWager(text: string, fallback: number): number {
  const trimmed = text.trim()
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : fallback
}

/** A Daily Double wager is between $5 and the max. */
export function clampDailyDoubleWager(wager: number, max: number): number {
  return Math.max(5, Math.min(wager, max))
}

/** Milliseconds left on a timer at `now`, from its anchor (main sends no ticks). */
export function remainingMs(
  timer: {
    readonly remainingAtAnchorMs: number
    readonly anchorAt: number
    readonly running: boolean
  },
  now: number,
): number {
  const remaining = timer.running
    ? timer.remainingAtAnchorMs - (now - timer.anchorAt)
    : timer.remainingAtAnchorMs
  return Math.max(0, remaining)
}

/** The timer ring's fill: remaining over the larger of start and remaining (added time). */
export function timerProgress(startingMs: number, remaining: number): number {
  const whole = Math.max(startingMs, remaining)
  return whole <= 0 ? 0 : remaining / whole
}
