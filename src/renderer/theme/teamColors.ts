import { TEAM_COLOR_OPTIONS } from '../../core/model/team'

/**
 * The CSS color for a team's color name (`Team.displayColor` in Macpardy). Unknown names, from
 * an old or hand-edited save, fall back to blue as Macpardy does.
 */
export function teamColor(name: string): string {
  const known = TEAM_COLOR_OPTIONS.includes(name.toLowerCase()) ? name.toLowerCase() : 'blue'
  return `var(--color-team-${known})`
}
