// Port of Macpardy's GameCommandAvailabilityTests.
import { describe, expect, it } from 'vitest'
import { ALL_PHASES, type GamePhase } from '../model/phase'
import { commandAvailability } from './commandAvailability'

const availability = (phase: GamePhase, hasGame = true) =>
  commandAvailability({ phase, hasSelectedGame: hasGame })

describe('GameCommandAvailabilityTests', () => {
  it('board offers round navigation only', () => {
    const board = availability('board')
    expect(board.canGoToFinal).toBe(true)
    expect(board.canAdvanceRound).toBe(true)
    expect(board.canReturnToBoard).toBe(false)
    expect(board.canRevealAnswer).toBe(false)
    expect(board.canControlTimer).toBe(false)
  })

  it('question offers answer and timer', () => {
    const question = availability('question')
    expect(question.canReturnToBoard).toBe(true)
    expect(question.canRevealAnswer).toBe(true)
    expect(question.canControlTimer).toBe(true)
    expect(question.canGoToFinal).toBe(false)
  })

  it('answer can return but not reveal again', () => {
    const answer = availability('answer')
    expect(answer.canReturnToBoard).toBe(true)
    expect(answer.canRevealAnswer).toBe(false)
    expect(answer.canControlTimer).toBe(false)
  })

  it('final question and answer keep the timer', () => {
    expect(availability('finalOpenpardyQuestion').canRevealAnswer).toBe(true)
    expect(availability('finalOpenpardyQuestion').canControlTimer).toBe(true)
    expect(availability('finalOpenpardyAnswer').canRevealAnswer).toBe(false)
    expect(availability('finalOpenpardyAnswer').canControlTimer).toBe(true)
  })

  it('buzzers can open only when turned on', () => {
    for (const phase of ALL_PHASES) {
      expect(availability(phase).canOpenBuzzers).toBe(true)
      const off = commandAvailability({ phase, hasSelectedGame: true, buzzersEnabled: false })
      expect(off.canOpenBuzzers).toBe(false)
      expect(off.canShowDisplay).toBe(true)
    }
  })

  it('join screen can show over every phase but setup', () => {
    for (const phase of ALL_PHASES) {
      expect(availability(phase).canShowJoinScreen, phase).toBe(phase !== 'setup')
    }
  })

  it('join screen needs buzzers on', () => {
    for (const phase of ALL_PHASES) {
      const off = commandAvailability({ phase, hasSelectedGame: true, buzzersEnabled: false })
      expect(off.canShowJoinScreen).toBe(false)
    }
  })

  it('only the display is enabled without a game', () => {
    for (const phase of ALL_PHASES) {
      const none = availability(phase, false)
      expect(none.canReturnToBoard).toBe(false)
      expect(none.canGoToFinal).toBe(false)
      expect(none.canAdvanceRound).toBe(false)
      expect(none.canRevealAnswer).toBe(false)
      expect(none.canControlTimer).toBe(false)
      expect(none.canOpenBuzzers).toBe(false)
      expect(none.canShowJoinScreen).toBe(false)
    }
  })

  it('display can be shown without a game', () => {
    for (const phase of ALL_PHASES) {
      expect(availability(phase, false).canShowDisplay).toBe(true)
      expect(availability(phase).canShowDisplay).toBe(true)
    }
  })
})
