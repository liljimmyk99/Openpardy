import type { GameStoreState } from '../../../../../core/game/gameStore'
import { DEFAULT_RESPONSE_SECONDS } from '../../../../../core/settings/appSettings'
import type { BuzzerView } from '../../../../../shared/ipc'
import { ResponseTimerDots } from '../../../../components/shared/buzzers/ResponseTimerDots'
import { useResponseCountdown } from '../../../../components/shared/buzzers/useResponseCountdown'
import { t } from '../../../../i18n/t'
import { teamColor } from '../../../../theme/teamColors'
import { AnimatedScore } from './AnimatedScore'
import styles from './Scoreboard.module.css'

/**
 * The scores under every phase (Macpardy `ScoreboardView`): each team's name in its color and
 * its score, without a `$`. With phones, the answering team's response dots sit above its score
 * (other teams keep the space so nothing jumps) and a team that lost its phone is flagged.
 */
export function Scoreboard({
  state,
  buzzer,
}: {
  readonly state: GameStoreState
  readonly buzzer?: BuzzerView | undefined
}) {
  const teams = state.game.teams
  const countdown = useResponseCountdown(state)
  const total = countdown?.totalSeconds ?? DEFAULT_RESPONSE_SECONDS
  return (
    <footer className={`${styles['scoreboard']} ${teams.length > 4 ? styles['tight'] : ''}`}>
      {teams.map((team) => {
        const answering = countdown?.teamId === team.id
        return (
          <div key={team.id} className={styles['team']} data-team={team.name}>
            <span className={styles['name']} style={{ color: teamColor(team.color) }}>
              {team.name}
            </span>
            {buzzer !== undefined && (
              <ResponseTimerDots
                lit={answering ? countdown.secondsLeft : 0}
                total={total}
                dotSize={14}
                hidden={!answering}
              />
            )}
            <AnimatedScore score={team.score} />
            {buzzer?.disconnectedTeamIds.includes(team.id) === true && (
              <span className={styles['disconnected']}>📵 {t('display.team.disconnected')}</span>
            )}
          </div>
        )
      })}
    </footer>
  )
}
