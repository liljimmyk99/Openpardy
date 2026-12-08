// Port of the game cases of Macpardy's AppSettingsTests.
import { describe, expect, it } from 'vitest'
import { TEAM_MAX_COUNT } from '../model/team'
import {
  clampQuestionTimerSeconds,
  clampResponseSeconds,
  gameSettings,
  SettingsKey,
  TEAM_COUNT_RANGE,
} from './appSettings'

function storeWith(values: Record<string, unknown>) {
  const stored = new Map(Object.entries(values))
  return gameSettings((key) => stored.get(key))
}

describe('AppSettingsTests (game)', () => {
  it('missing keys fall back to defaults', () => {
    const settings = storeWith({})
    expect(settings.questionTimerSeconds()).toBe(15)
    expect(settings.responseSeconds()).toBe(5)
    expect(settings.defaultTeamCount()).toBe(3)
    expect(settings.customTeamName(0)).toBeUndefined()
  })

  it('timer clamps to range and steps', () => {
    expect(clampQuestionTimerSeconds(1)).toBe(5)
    expect(clampQuestionTimerSeconds(200)).toBe(60)
    expect(clampQuestionTimerSeconds(22)).toBe(20)
    expect(clampQuestionTimerSeconds(23)).toBe(25)
    expect(storeWith({ [SettingsKey.questionTimerSeconds]: 999 }).questionTimerSeconds()).toBe(60)
  })

  it('response seconds clamp', () => {
    expect(clampResponseSeconds(0)).toBe(3)
    expect(clampResponseSeconds(99)).toBe(30)
    expect(storeWith({ [SettingsKey.responseSeconds]: 10 }).responseSeconds()).toBe(10)
  })

  it('team count clamps to max', () => {
    expect(TEAM_COUNT_RANGE.max).toBe(TEAM_MAX_COUNT)
    expect(storeWith({ [SettingsKey.defaultTeamCount]: 0 }).defaultTeamCount()).toBe(1)
    expect(storeWith({ [SettingsKey.defaultTeamCount]: 50 }).defaultTeamCount()).toBe(
      TEAM_MAX_COUNT,
    )
  })

  it('default new teams supports six from settings', () => {
    expect(storeWith({ [SettingsKey.defaultTeamCount]: 6 }).defaultTeamCount()).toBe(6)
  })

  it('team names are trimmed, capped and empty means default', () => {
    const settings = storeWith({
      [`${SettingsKey.teamNamePrefix}0`]: '  Cats  ',
      [`${SettingsKey.teamNamePrefix}1`]: '   ',
      [`${SettingsKey.teamNamePrefix}2`]: 'x'.repeat(150),
    })
    expect(settings.customTeamName(0)).toBe('Cats')
    expect(settings.customTeamName(1)).toBeUndefined()
    expect(settings.customTeamName(2)?.length).toBe(100)
  })

  it('ignores stored values of the wrong type', () => {
    const settings = storeWith({
      [SettingsKey.questionTimerSeconds]: '30',
      [SettingsKey.responseSeconds]: 7.5,
      [`${SettingsKey.teamNamePrefix}0`]: 42,
    })
    expect(settings.questionTimerSeconds()).toBe(15)
    expect(settings.responseSeconds()).toBe(5)
    expect(settings.customTeamName(0)).toBeUndefined()
  })
})
