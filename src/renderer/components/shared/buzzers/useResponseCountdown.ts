import type { GameStoreState } from '../../../../core/game/gameStore'
import { useTimerRemaining } from '../../../hooks/useTimerRemaining'

export interface LiveResponseCountdown {
  readonly teamId: string
  /** Whole seconds left, rounded up. */
  readonly secondsLeft: number
  readonly totalSeconds: number
}

/** The answering team and its seconds left, redrawn locally while the response timer runs. */
export function useResponseCountdown(state: GameStoreState): LiveResponseCountdown | undefined {
  const remaining = useTimerRemaining(state.responseTimer)
  const countdown = state.responseCountdown
  if (countdown === undefined) return undefined
  return {
    teamId: countdown.teamId,
    secondsLeft: Math.max(0, Math.ceil(Math.round(remaining / 100) / 10)),
    totalSeconds: countdown.totalSeconds,
  }
}
