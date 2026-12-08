import type { Team } from '../../../../../core/model/team'
import { teamColor } from '../../../../theme/teamColors'
import styles from './Scoreboard.module.css'

/**
 * The scores under every phase (Macpardy `ScoreboardView`): each team's name in its color and
 * its score, without a `$`. Phone status and response dots arrive with buzzers (#5).
 */
export function Scoreboard({ teams }: { readonly teams: readonly Team[] }) {
  return (
    <footer className={`${styles['scoreboard']} ${teams.length > 4 ? styles['tight'] : ''}`}>
      {teams.map((team) => (
        <div key={team.id} className={styles['team']} data-team={team.name}>
          <span className={styles['name']} style={{ color: teamColor(team.color) }}>
            {team.name}
          </span>
          <span className={styles['score']}>{team.score}</span>
        </div>
      ))}
    </footer>
  )
}
