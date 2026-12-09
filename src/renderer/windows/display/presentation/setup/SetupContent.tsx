import type { Team } from '../../../../../core/model/team'
import type { BuzzerView } from '../../../../../shared/ipc'
import { BuzzerReconnectingBanner } from '../../../../components/shared/buzzers/BuzzerReconnectingBanner'
import { t } from '../../../../i18n/t'
import { teamColor } from '../../../../theme/teamColors'
import { DisplayJoinPanel } from '../join/DisplayJoinPanel'
import join from '../join/Join.module.css'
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
 * team. With phone buzzers it shows how to join and which teams have a phone.
 */
export function SetupContent({
  teams,
  buzzer,
}: {
  readonly teams: readonly Team[]
  /** Undefined when buzzers are off: just the teams, no join code or QR. */
  readonly buzzer?: BuzzerView | undefined
}) {
  const joining = buzzer?.isRunning === true && buzzer.baseUrl !== undefined
  // Buzzers on but the server isn't up yet (or failed): the host's screen says why.
  if (buzzer !== undefined && !joining) {
    return (
      <div className={styles['root']}>
        <h1 className={styles['title']}>{t('display.setup.title')}</h1>
        <p className={styles['waiting']}>{t('display.setup.waiting')}</p>
      </div>
    )
  }
  return (
    <div className={styles['root']}>
      <h1 className={styles['title']}>{t('display.setup.title')}</h1>
      {buzzer?.isReconnecting === true && <BuzzerReconnectingBanner />}
      {joining && <DisplayJoinPanel buzzer={buzzer} />}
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
                {joining && (
                  <span
                    className={`${join['status']} ${
                      buzzer.claimedTeamIds.includes(team.id)
                        ? join['connected']
                        : join['notConnected']
                    }`}
                  >
                    {buzzer.claimedTeamIds.includes(team.id)
                      ? `✓ ${t('display.setup.team.connected')}`
                      : t('display.setup.team.not_connected')}
                  </span>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
