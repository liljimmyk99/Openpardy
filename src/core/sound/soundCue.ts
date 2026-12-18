import type { GamePhase } from '../model/phase'
import type { SoundEffect } from './soundEffect'

/** Which music loop plays in a phase (Macpardy `SoundCue.Music`). */
export type MusicCue = 'board' | 'final'

/** What the sound should do when the game enters a phase. */
export interface SoundCue {
  /** Plays once, if any. */
  readonly effect?: SoundEffect
  /** The music that should be playing in this phase, if any. */
  readonly music?: MusicCue
}

export function soundCueEntering(phase: GamePhase): SoundCue {
  switch (phase) {
    case 'board':
      return { music: 'board' }
    case 'dailyDouble':
      return { effect: 'daily_double' }
    case 'finalOpenpardyCategory':
      return { effect: 'final_openpardy' }
    case 'finalOpenpardyQuestion':
      // While teams write their answers.
      return { music: 'final' }
    case 'setup':
    case 'question':
    case 'answer':
    case 'finalOpenpardyAnswer':
      return {}
  }
}
