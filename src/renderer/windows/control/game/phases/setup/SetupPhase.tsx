import type { GameStoreState } from '../../../../../../core/game/gameStore'
import { TEAM_MAX_COUNT } from '../../../../../../core/model/team'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import game from '../../game.module.css'
import { TeamSetupCard } from './TeamSetupCard'
import styles from './SetupPhase.module.css'

/**
 * Team setup before the first clue (Macpardy `SetupControlView`): up to six team cards, and the
 * Start Game panel. With phone buzzers (#5) the panel shows the join details instead.
 */
export function SetupPhase({ state }: { readonly state: GameStoreState }) {
  const teams = state.game.teams
  const emptySlots = Math.max(0, TEAM_MAX_COUNT - teams.length - 1)
  return (
    <div className={styles['root']}>
      <section className={styles['teams']}>
        <h2 className={game['sectionHeader']}>
          {t('control.setup.teams_header', [teams.length, TEAM_MAX_COUNT])}
        </h2>
        <div className={styles['grid']}>
          {teams.map((team) => (
            <TeamSetupCard key={team.id} team={team} canRemove={teams.length > 1} />
          ))}
          {teams.length < TEAM_MAX_COUNT && (
            <LoggedButton
              location="Control › Setup › Add team"
              className={styles['addTeam']}
              onClick={() => {
                send({ type: 'addTeam' })
              }}
            >
              <span className={styles['addIcon']} aria-hidden="true">
                +
              </span>
              {t('control.setup.button.add_team')}
            </LoggedButton>
          )}
          {Array.from({ length: emptySlots }, (_, index) => (
            <div key={`empty-${index}`} />
          ))}
        </div>
      </section>
      <section className={styles['side']}>
        <h2 className={game['sectionHeader']}>{t('control.setup.no_buzzers.title')}</h2>
        <div className={`${game['panel']} ${styles['sidePanel']}`}>
          <div className={styles['noBuzzers']}>
            <span className={styles['noBuzzersIcon']} aria-hidden="true">
              📵
            </span>
            <strong className={styles['message']}>{t('control.setup.no_buzzers.message')}</strong>
            <span className={styles['hint']}>{t('control.setup.no_buzzers.hint')}</span>
          </div>
          <LoggedButton
            location="Control › Setup › Start game"
            className={`${buttons['button']} ${buttons['gold']} ${buttons['extraLarge']} ${buttons['fullWidth']}`}
            onClick={() => {
              send({ type: 'startGame' })
            }}
          >
            ▶ {t('control.setup.button.start_game')}
          </LoggedButton>
        </div>
      </section>
    </div>
  )
}
