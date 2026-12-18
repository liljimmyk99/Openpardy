import { describe, expect, it } from 'vitest'
import { ALL_PHASES } from '../model/phase'
import { soundCueEntering } from './soundCue'

describe('soundCueEntering', () => {
  it('plays music on the board only', () => {
    for (const phase of ALL_PHASES) {
      expect(soundCueEntering(phase).playsMusic, phase).toBe(phase === 'board')
    }
  })

  it('plays the Daily Double and Final stings on entering those phases', () => {
    expect(soundCueEntering('dailyDouble').effect).toBe('daily_double')
    expect(soundCueEntering('finalOpenpardyCategory').effect).toBe('final_openpardy')
    expect(soundCueEntering('question').effect).toBeUndefined()
  })

  it('other phases are silent', () => {
    for (const phase of ALL_PHASES) {
      if (phase === 'dailyDouble' || phase === 'finalOpenpardyCategory') continue
      expect(soundCueEntering(phase).effect, phase).toBeUndefined()
    }
  })
})
