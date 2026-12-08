// Port of Macpardy's TeamTests (the addTeam cases are in core/game/gameStore.test.ts).
import { describe, expect, it } from 'vitest'
import { testTranslate } from '../game/testing'
import { gameSettings, SettingsKey } from '../settings/appSettings'
import { sequentialIds } from '../util/ids'
import {
  defaultNewTeams,
  describeTeam,
  makeTeam,
  nextColor,
  TEAM_DEFAULT_COLORS,
  TEAM_MAX_COUNT,
} from './team'

describe('TeamTests', () => {
  it('max count is six with a color each', () => {
    expect(TEAM_MAX_COUNT).toBe(6)
    expect(TEAM_DEFAULT_COLORS.length).toBeGreaterThanOrEqual(TEAM_MAX_COUNT)
    expect(new Set(TEAM_DEFAULT_COLORS).size).toBe(TEAM_DEFAULT_COLORS.length)
  })

  it('next color wraps when all are taken', () => {
    const newId = sequentialIds()
    const teams = TEAM_DEFAULT_COLORS.map((color) => makeTeam({ id: newId(), name: color, color }))
    expect(TEAM_DEFAULT_COLORS).toContain(nextColor(teams))
  })

  it('next color ignores case', () => {
    expect(nextColor([makeTeam({ id: 'A', name: 'A', color: 'Blue' })])).toBe('red')
  })

  it('default new teams use the count and names from settings', () => {
    const stored = new Map<string, unknown>([
      [SettingsKey.defaultTeamCount, 6],
      [`${SettingsKey.teamNamePrefix}1`, 'Cats'],
    ])
    const teams = defaultNewTeams({
      settings: gameSettings((key) => stored.get(key)),
      t: testTranslate,
      newId: sequentialIds(),
    })
    expect(teams.map((team) => team.name)).toEqual([
      'Team 1',
      'Cats',
      'Team 3',
      'Team 4',
      'Team 5',
      'Team 6',
    ])
    expect(teams.map((team) => team.color)).toEqual(TEAM_DEFAULT_COLORS)
    expect(teams.every((team) => team.score === 0)).toBe(true)
  })

  it('describes a team by name and score', () => {
    expect(describeTeam(makeTeam({ id: 'A', name: 'Blue', score: 400 }))).toBe("'Blue' $400")
  })
})
