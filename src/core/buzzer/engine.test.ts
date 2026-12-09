import { describe, expect, it } from 'vitest'
import { fixedRandom } from '../util/random'
import { BuzzerEngine } from './engine'
import type { Buzz } from './tieResolver'

const teamA = 'TEAM-A'
const teamB = 'TEAM-B'
const teamC = 'TEAM-C'
const all = new Set([teamA, teamB, teamC])
const first = fixedRandom(0)

function buzz(teamId: string, score = 0): Buzz {
  return { teamId, receivedAt: 0, score }
}

function armedEngine(): BuzzerEngine {
  const engine = new BuzzerEngine()
  engine.apply('armed')
  return engine
}

describe('BuzzerEngine', () => {
  it('answers a buzz while disabled with too early', () => {
    const engine = new BuzzerEngine()
    expect(engine.buzz(buzz(teamA))).toBe('tooEarly')
    expect(engine.phoneState(teamA)).toBe('waiting')
  })

  it('cannot be pressed on a Daily Double', () => {
    const engine = new BuzzerEngine()
    engine.apply('unavailable')
    expect(engine.buzz(buzz(teamA))).toBe('ignored')
    expect(engine.phoneState(teamA)).toBe('unavailable')
  })

  it('opens the window on the first buzz, which wins when alone', () => {
    const engine = armedEngine()
    expect(engine.buzz(buzz(teamA))).toBe('windowStarted')
    expect(engine.phoneState(teamA)).toBe('pressed')
    expect(engine.phoneState(teamB)).toBe('armed')
    expect(engine.closeWindow(first)?.teamId).toBe(teamA)
    expect(engine.firstBuzzTeamId).toBe(teamA)
    expect(engine.phoneState(teamA)).toBe('first')
    expect(engine.phoneState(teamB)).toBe('waiting')
  })

  it('sends buzzes inside the window through the tie resolver', () => {
    const engine = armedEngine()
    engine.buzz(buzz(teamA, 800))
    expect(engine.buzz(buzz(teamB, 200))).toBe('addedToWindow')
    expect(engine.closeWindow(first)?.teamId).toBe(teamB)
  })

  it('ignores a buzz after the window', () => {
    const engine = armedEngine()
    engine.buzz(buzz(teamA))
    engine.closeWindow(first)
    expect(engine.buzz(buzz(teamB))).toBe('ignored')
    expect(engine.firstBuzzTeamId).toBe(teamA)
  })

  it('ignores a duplicate buzz from the same team', () => {
    const engine = armedEngine()
    engine.buzz(buzz(teamA))
    expect(engine.buzz(buzz(teamA))).toBe('ignored')
  })

  it('locks a wrong team out and re-arms the others', () => {
    const engine = armedEngine()
    engine.buzz(buzz(teamA))
    engine.closeWindow(first)
    engine.markWrong(teamA, all)
    expect(engine.firstBuzzTeamId).toBeUndefined()
    expect(engine.phoneState(teamA)).toBe('lockedOut')
    expect(engine.phoneState(teamB)).toBe('armed')
    expect(engine.buzz(buzz(teamA))).toBe('ignored')
    expect(engine.buzz(buzz(teamB))).toBe('windowStarted')
  })

  it('stays disabled when every team is locked out', () => {
    const engine = armedEngine()
    for (const team of [teamA, teamB]) {
      engine.buzz(buzz(team))
      engine.closeWindow(first)
      engine.markWrong(team, new Set([teamA, teamB]))
    }
    expect(engine.phase).toEqual({ kind: 'disabled', pressable: true })
  })

  it('keeps the current answerer when another team is marked wrong', () => {
    const engine = armedEngine()
    engine.buzz(buzz(teamA))
    engine.closeWindow(first)
    engine.markWrong(teamB, all)
    expect(engine.firstBuzzTeamId).toBe(teamA)
    expect(engine.phoneState(teamB)).toBe('lockedOut')
  })

  it('disables the buzzers on a correct answer', () => {
    const engine = armedEngine()
    engine.buzz(buzz(teamA))
    engine.closeWindow(first)
    engine.markCorrect()
    expect(engine.firstBuzzTeamId).toBeUndefined()
    expect(engine.buzz(buzz(teamB))).toBe('tooEarly')
  })

  it('clears lockouts and buzzes on a mode change', () => {
    const engine = armedEngine()
    engine.buzz(buzz(teamA))
    engine.closeWindow(first)
    engine.markWrong(teamA, all)
    engine.apply('disabled')
    engine.apply('armed')
    expect(engine.phoneState(teamA)).toBe('armed')
    expect(engine.buzz(buzz(teamA))).toBe('windowStarted')
  })
})
