import type { Team } from '../../../../../core/model/team'
import { t } from '../../../../i18n/t'
import { teamColor } from '../../../../theme/teamColors'
import styles from './SetupContent.module.css'

/** Teams per row: all of them up to four, then three (Macpardy `DisplayTeamConnectionRow`). */
function rowsOf(teams: readonly Team[]): Team[][] {
  const perRow = teams.length > 4 ? 3 : Math.max(teams.length, 1)
  const rows: Team[][] = []
  for (let start = 0; start < teams.length; start += perRow) {
    rows.push(teams.slice(start, start + perRow))
  }
  return rows
}

/**
 * The Display before the first clue (Macpardy `setupPhaseContent`): the title and a chip per
 * team. With phone buzzers (#5) it shows the join code and who's connected.
 */
export function SetupContent({ teams }: { readonly teams: readonly Team[] }) {
  return (
    <div className={styles['root']}>
      <h1 className={styles['title']}>{t('display.setup.title')}</h1>
      <div className={styles['rows']}>
        {rowsOf(teams).map((row) => (
          <div key={row.map((team) => team.id).join()} className={styles['row']}>
            {row.map((team) => (
              <div
                key={team.id}
                className={styles['chip']}
                style={{ borderColor: teamColor(team.color) }}
              >
                <span className={styles['name']} style={{ color: teamColor(team.color) }}>
                  {team.name}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
