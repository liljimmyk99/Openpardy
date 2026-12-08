import type { Translate } from '../i18n/translator'
import type { GameSettings } from '../settings/appSettings'
import type { IdGenerator } from '../util/ids'

export interface Team {
  readonly id: string
  readonly name: string
  readonly score: number
  readonly color: string
}

/** Most teams a game can have; each can be claimed by one buzzer phone. One per color. */
export const TEAM_MAX_COUNT = 6

/** Color names a team can pick, in picker order. Display colors live in renderer/theme. */
export const TEAM_COLOR_OPTIONS: readonly string[] = [
  'blue',
  'red',
  'green',
  'yellow',
  'purple',
  'orange',
]

/** Colors given to new teams, in order. One per team up to `TEAM_MAX_COUNT`. */
export const TEAM_DEFAULT_COLORS = TEAM_COLOR_OPTIONS

export function makeTeam(init: {
  readonly id: string
  readonly name: string
  readonly score?: number
  readonly color?: string
}): Team {
  return { id: init.id, name: init.name, score: init.score ?? 0, color: init.color ?? 'blue' }
}

/** The first default color no team is using, or the next one in order when all are taken. */
export function nextColor(teams: readonly Team[]): string {
  const used = new Set(teams.map((team) => team.color.toLowerCase()))
  return (
    TEAM_DEFAULT_COLORS.find((color) => !used.has(color)) ??
    TEAM_DEFAULT_COLORS[teams.length % TEAM_DEFAULT_COLORS.length] ??
    'blue'
  )
}

/** The starting teams, using the count and names from Settings. */
export function defaultNewTeams(deps: {
  readonly settings: GameSettings
  readonly t: Translate
  readonly newId: IdGenerator
}): Team[] {
  return Array.from({ length: deps.settings.defaultTeamCount() }, (_, index) =>
    makeTeam({
      id: deps.newId(),
      name: deps.settings.customTeamName(index) ?? deps.t('team.default_name', [index + 1]),
      color: TEAM_DEFAULT_COLORS[index % TEAM_DEFAULT_COLORS.length] ?? 'blue',
    }),
  )
}

/** "'Blue' $400". The game store adds the team's number. */
export function describeTeam(team: Team): string {
  return `'${team.name}' $${team.score}`
}
