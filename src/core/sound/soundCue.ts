import type { GamePhase } from '../model/phase'
import type { SoundEffect } from './soundEffect'

/** What the sound should do when the game enters a phase. */
export interface SoundCue {
  /** Plays once, if any. */
  readonly effect?: SoundEffect
  /** Whether the background music should be playing in this phase. */
  readonly playsMusic: boolean
}

export function soundCueEntering(phase: GamePhase): SoundCue {
  switch (phase) {
    case 'board':
      return { playsMusic: true }
    case 'dailyDouble':
      return { effect: 'daily_double', playsMusic: false }
    case 'finalOpenpardyCategory':
      return { effect: 'final_openpardy', playsMusic: false }
    case 'setup':
    case 'question':
    case 'answer':
    case 'finalOpenpardyQuestion':
    case 'finalOpenpardyAnswer':
      return { playsMusic: false }
  }
}
