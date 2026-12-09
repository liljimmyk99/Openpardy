import { TEAM_COLOR_OPTIONS, type Team } from '../../../../../../core/model/team'
import { TEAM_NAME_MAX_LENGTH } from '../../../../../../core/settings/appSettings'
import type { TranslationKey } from '../../../../../../core/i18n/translator'
import type { BuzzerView } from '../../../../../../shared/ipc'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { useLogCommit } from '../../../../../logging/hooks'
import { teamColor } from '../../../../../theme/teamColors'
import { phoneStatus } from '../../components/buzzerStatus/buzzerStatus.helpers'
import styles from './SetupPhase.module.css'

/** One team's name, color, phone and Remove (Macpardy `TeamSetupCard`). */
export function TeamSetupCard({
  team,
  canRemove,
  buzzer,
}: {
  readonly team: Team
  readonly canRemove: boolean
  /** Undefined when buzzers are off. */
  readonly buzzer?: BuzzerView | undefined
}) {
  const phone = buzzer === undefined ? undefined : phoneStatus(team.id, buzzer)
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
        {phone !== undefined && (
          <span className={styles[`phone-${phone}`]}>
            {phone === 'connected'
              ? `📱 ${t('control.buzzer.team.connected')}`
              : phone === 'disconnected'
                ? `📵 ${t('control.team.disconnected')}`
                : t('control.buzzer.team.waiting')}
          </span>
        )}
        {phone === 'connected' && (
          <LoggedButton
            location={`Control › Setup › ${team.name} › Remove phone`}
            className={`${buttons['button']} ${buttons['borderless']}`}
            title={t('control.team.remove_phone.help')}
            onClick={() => {
              send({ type: 'buzzerRemovePhone', teamId: team.id })
            }}
          >
            {t('control.team.remove_phone')}
          </LoggedButton>
        )}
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
