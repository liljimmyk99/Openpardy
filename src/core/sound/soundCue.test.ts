import { describe, expect, it } from 'vitest'
import { ALL_PHASES } from '../model/phase'
import { soundCueEntering } from './soundCue'

describe('soundCueEntering', () => {
  it('board and Final question have their own music, other phases none', () => {
    for (const phase of ALL_PHASES) {
      const expected =
        phase === 'board' ? 'board' : phase === 'finalOpenpardyQuestion' ? 'final' : undefined
      expect(soundCueEntering(phase).music, phase).toBe(expected)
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
