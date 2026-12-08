// Which Game menu actions apply in the current phase. The menu and the Control toolbar both
// read this so they can't disagree.

import type { GamePhase } from '../model/phase'

export interface CommandAvailabilityInput {
  readonly phase: GamePhase
  readonly hasSelectedGame: boolean
  /** The Buzzers setting; off means no phones this game. */
  readonly buzzersEnabled?: boolean
}

export interface CommandAvailability {
  readonly canReturnToBoard: boolean
  readonly canGoToFinal: boolean
  readonly canAdvanceRound: boolean
  readonly canRevealAnswer: boolean
  /** The timer is on screen on a clue and during the Final question and answer. */
  readonly canControlTimer: boolean
  /** Before a game is picked the Display shows a waiting screen, so it can go on the TV early. */
  readonly canShowDisplay: boolean
  readonly canOpenBuzzers: boolean
  /** The join screen can go over any phase but setup, which already shows it. */
  readonly canShowJoinScreen: boolean
}

export function commandAvailability({
  phase,
  hasSelectedGame,
  buzzersEnabled = true,
}: CommandAvailabilityInput): CommandAvailability {
  const canOpenBuzzers = hasSelectedGame && buzzersEnabled
  return {
    canReturnToBoard: hasSelectedGame && (phase === 'question' || phase === 'answer'),
    canGoToFinal: hasSelectedGame && phase === 'board',
    canAdvanceRound: hasSelectedGame && phase === 'board',
    canRevealAnswer:
      hasSelectedGame && (phase === 'question' || phase === 'finalOpenpardyQuestion'),
    canControlTimer:
      hasSelectedGame &&
      (phase === 'question' ||
        phase === 'finalOpenpardyQuestion' ||
        phase === 'finalOpenpardyAnswer'),
    canShowDisplay: true,
    canOpenBuzzers,
    canShowJoinScreen: canOpenBuzzers && phase !== 'setup',
  }
}
