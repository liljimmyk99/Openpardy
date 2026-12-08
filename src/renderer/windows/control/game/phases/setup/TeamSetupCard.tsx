import { TEAM_COLOR_OPTIONS, type Team } from '../../../../../../core/model/team'
import { TEAM_NAME_MAX_LENGTH } from '../../../../../../core/settings/appSettings'
import type { TranslationKey } from '../../../../../../core/i18n/translator'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { useLogCommit } from '../../../../../logging/hooks'
import { teamColor } from '../../../../../theme/teamColors'
import styles from './SetupPhase.module.css'

/** One team's name, color and Remove (Macpardy `TeamSetupCard`). */
export function TeamSetupCard({
  team,
  canRemove,
}: {
  readonly team: Team
  readonly canRemove: boolean
}) {
  const logCommit = useLogCommit(`Control › Setup › ${team.name} › Name`)
  const commit = (value: string) => {
    if (value === team.name) return
    logCommit(value)
    send({ type: 'renameTeam', teamId: team.id, name: value })
  }
  return (
    <article className={styles['card']}>
      <span className={styles['bar']} style={{ background: teamColor(team.color) }} />
      <label className={styles['field']}>
        <span className={styles['label']}>{t('control.setup.team_name_label')}</span>
        <input
          // Remount when the store changes the name (trimmed or cut to length).
          key={team.name}
          className={styles['nameInput']}
          defaultValue={team.name}
          maxLength={TEAM_NAME_MAX_LENGTH * 2}
          placeholder={t('control.setup.team_name_placeholder')}
          onBlur={(event) => {
            commit(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit(event.currentTarget.value)
          }}
        />
      </label>
      <div className={styles['field']}>
        <span className={styles['label']}>{t('control.setup.color_picker_label')}</span>
        <div className={styles['swatches']}>
          {TEAM_COLOR_OPTIONS.map((color) => {
            const name = t(`color.${color}` as TranslationKey)
            const selected = team.color === color
            return (
              <LoggedButton
                key={color}
                location={`Control › Setup › ${team.name} › Color ${color}`}
                className={`${styles['swatch']} ${selected ? styles['selected'] : ''}`}
                style={{ background: teamColor(color) }}
                aria-label={name}
                aria-pressed={selected}
                title={name}
                onClick={() => {
                  send({ type: 'setTeamColor', teamId: team.id, color })
                }}
              />
            )
          })}
        </div>
      </div>
      <div className={styles['cardFooter']}>
        {canRemove && (
          <LoggedButton
            location={`Control › Setup › ${team.name} › Remove`}
            className={`${buttons['button']} ${buttons['borderless']} ${buttons['destructive']}`}
            onClick={() => {
              send({ type: 'removeTeam', teamId: team.id })
            }}
          >
            {t('control.setup.button.remove_team')}
          </LoggedButton>
        )}
      </div>
    </article>
  )
}
