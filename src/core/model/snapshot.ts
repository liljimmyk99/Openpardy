import type { Game } from './game'
import type { GamePhase } from './phase'

/** Bumped only for breaking changes, in step with Macpardy. */
export const SNAPSHOT_SCHEMA_VERSION = 1

/**
 * Everything needed to resume a game after a quit or crash (Macpardy `GameSnapshot`), in
 * memory. Openpardy field names; the JSON codec that writes Macpardy's keys
 * (`finalMacpardyWagers`, …) and Swift phase raw values is issue #3. No buzzer state.
 */
export interface GameSnapshot {
  readonly schemaVersion: number
  /** ISO 8601. */
  readonly savedAt: string
  readonly game: Game
  readonly phase: GamePhase
  readonly currentQuestionId?: string
  readonly currentCategoryTitle?: string
  readonly dailyDoubleTeamId?: string
  readonly dailyDoubleWager: number
  /** Wagers by team id. A missing team hasn't wagered. */
  readonly finalOpenpardyWagers: Readonly<Record<string, number>>
  /** Final answers from phones by team id. Missing in saves from before answers existed. */
  readonly finalOpenpardyAnswers?: Readonly<Record<string, string>>
  readonly finalOpenpardyRevealedTeamId?: string
}
