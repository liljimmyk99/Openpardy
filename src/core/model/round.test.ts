import { describe, expect, it } from 'vitest'
import { ALL_PHASES, PHASE_WIRE, phaseFromWire } from './phase'
import { describeRound, ROUND_KINDS, ROUND_WIRE, roundFromWire } from './round'

describe('round and phase contract values', () => {
  it('keeps the Macpardy wire values', () => {
    expect(ROUND_WIRE).toEqual({
      openpardy: 'macpardy',
      doubleOpenpardy: 'doubleMacpardy',
      finalOpenpardy: 'finalMacpardy',
    })
    expect(PHASE_WIRE.finalOpenpardyCategory).toBe('Final Macpardy Category')
    expect(PHASE_WIRE.dailyDouble).toBe('Daily Double')
  })

  it('round-trips every value', () => {
    for (const kind of ROUND_KINDS) expect(roundFromWire(ROUND_WIRE[kind])).toBe(kind)
    for (const phase of ALL_PHASES) expect(phaseFromWire(PHASE_WIRE[phase])).toBe(phase)
    expect(roundFromWire('openpardy')).toBeUndefined()
    expect(phaseFromWire('board')).toBeUndefined()
  })

  it('describes rounds as in log lines', () => {
    expect(describeRound('openpardy')).toBe('R1')
    expect(describeRound('doubleOpenpardy')).toBe('R2')
    expect(describeRound('finalOpenpardy')).toBe('Final')
  })
})
