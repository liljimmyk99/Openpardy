import type { GameStoreState } from '../../../../../../core/game/gameStore'
import type { BuzzerView } from '../../../../../../shared/ipc'
import type { TeamStripMode } from '../../controlView.helpers'
import { TeamScoreCard } from './TeamScoreCard'
import styles from './TeamScoreStrip.module.css'

/** One card per team under the Control screens (Macpardy `TeamScoreStripView`). */
export function TeamScoreStrip({
  state,
  mode,
  buzzer,
}: {
  readonly state: GameStoreState
  readonly mode: TeamStripMode
  readonly buzzer: BuzzerView
}) {
  return (
    <div className={styles['strip']}>
      {state.game.teams.map((team) => (
        <TeamScoreCard key={team.id} team={team} mode={mode} buzzer={buzzer} />
      ))}
    </div>
  )
}
