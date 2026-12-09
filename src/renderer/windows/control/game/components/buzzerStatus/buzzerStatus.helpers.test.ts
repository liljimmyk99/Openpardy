import { describe, expect, it } from 'vitest'
import type { Team } from '../../../../../../core/model/team'
import type { BuzzerView } from '../../../../../../shared/ipc'
import {
  buzzerButtonTitle,
  buzzerStatusTone,
  connectedTeamCount,
  phoneStatus,
} from './buzzerStatus.helpers'

const team = (id: string): Team => ({ id, name: id, score: 0, color: 'red' })
const teams = [team('A'), team('B'), team('C')]

const buzzer = (overrides: Partial<BuzzerView> = {}): BuzzerView => ({
  isRunning: true,
  isReconnecting: false,
  joinCode: 'ABC123',
  connectedCount: 0,
  claimedTeamIds: [],
  disconnectedTeamIds: [],
  isJoinScreenOnDisplay: false,
  ...overrides,
})

describe('buzzerStatus helpers', () => {
  it('counts only teams of this game with a phone', () => {
    expect(connectedTeamCount(teams, buzzer({ claimedTeamIds: ['A', 'Z'] }))).toBe(1)
  })

  it('titles the button with the PIN and phones, or plain when off', () => {
    expect(buzzerButtonTitle(teams, buzzer({ claimedTeamIds: ['A', 'B'] }))).toBe(
      'Buzzers · ABC123 · 2/3',
    )
    expect(buzzerButtonTitle(teams, buzzer({ isRunning: false }))).toBe('Buzzers')
  })

  it('picks the status color as Macpardy does', () => {
    expect(buzzerStatusTone(teams, buzzer({ startError: 'x' }))).toBe('error')
    expect(buzzerStatusTone(teams, buzzer({ isReconnecting: true }))).toBe('warning')
    expect(buzzerStatusTone(teams, buzzer({ disconnectedTeamIds: ['A'] }))).toBe('warning')
    expect(buzzerStatusTone(teams, buzzer({ claimedTeamIds: ['A'] }))).toBe('connected')
    expect(buzzerStatusTone(teams, buzzer())).toBe('idle')
  })

  it("tells each team's phone status", () => {
    const view = buzzer({ claimedTeamIds: ['A'], disconnectedTeamIds: ['B'] })
    expect(phoneStatus('A', view)).toBe('connected')
    expect(phoneStatus('B', view)).toBe('disconnected')
    expect(phoneStatus('C', view)).toBe('waiting')
  })
})
