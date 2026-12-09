import type { Team } from '../../../../../../core/model/team'
import type { BuzzerView } from '../../../../../../shared/ipc'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { teamColor } from '../../../../../theme/teamColors'
import type { TeamStripMode } from '../../controlView.helpers'
import { ScoreContextMenu, useContextMenu } from './ScoreContextMenu'
import styles from './TeamScoreStrip.module.css'

/**
 * A team's name, score and the buttons for the phase (Macpardy `TeamScoreCard`). Right-click
 * resets the score. With phones, the team that buzzed first is tinted, and an icon shows its
 * phone's status.
 */
export function TeamScoreCard({
  team,
  mode,
  buzzer,
}: {
  readonly team: Team
  readonly mode: TeamStripMode
  readonly buzzer: BuzzerView
}) {
  const menu = useContextMenu()
  const buzzedFirst = buzzer.firstBuzzTeamId === team.id
  const showsClueButtons =
    mode.kind === 'clue' &&
    (mode.dailyDoubleTeamId === undefined || mode.dailyDoubleTeamId === team.id)

  const judge = (isCorrect: boolean, amount: number, isDailyDouble: boolean) => {
    send({
      type: 'adjustScore',
      teamId: team.id,
      amount: isCorrect ? amount : -amount,
      reason: isCorrect ? 'correct' : 'incorrect',
    })
    // Daily Doubles never touch the buzzers.
    if (!isDailyDouble) send({ type: 'judgeResponse', teamId: team.id, isCorrect })
  }

  return (
    <div
      className={`${styles['card']} ${buzzedFirst ? styles['buzzedFirst'] : ''}`}
      onContextMenu={menu.open}
    >
      <span className={styles['bar']} style={{ background: teamColor(team.color) }} />
      <div className={styles['info']}>
        <span className={styles['name']}>
          {team.name}
          <PhoneFlag teamId={team.id} buzzer={buzzer} buzzedFirst={buzzedFirst} />
        </span>
        <span className={styles['score']}>{t('common.dollars', [team.score])}</span>
      </div>
      {mode.kind === 'manual' && (
        <div className={styles['buttons']}>
          <LoggedButton
            location={`Control › Score strip › ${team.name} › −100`}
            className={`${buttons['button']} ${buttons['large']}`}
            onClick={() => {
              send({ type: 'adjustScore', teamId: team.id, amount: -100, reason: 'hostEdit' })
            }}
          >
            {t('control.score.amount.minus_100')}
          </LoggedButton>
          <LoggedButton
            location={`Control › Score strip › ${team.name} › +100`}
            className={`${buttons['button']} ${buttons['large']}`}
            onClick={() => {
              send({ type: 'adjustScore', teamId: team.id, amount: 100, reason: 'hostEdit' })
            }}
          >
            {t('control.score.amount.plus_100')}
          </LoggedButton>
        </div>
      )}
      {mode.kind === 'clue' && showsClueButtons && (
        <div className={styles['buttons']}>
          <LoggedButton
            location={`Control › Score strip › ${team.name} › Wrong`}
            className={`${buttons['button']} ${buttons['large']} ${buttons['wrong']}`}
            aria-label={t('control.score.button.wrong_value', [mode.amount])}
            onClick={() => {
              judge(false, mode.amount, mode.dailyDoubleTeamId !== undefined)
            }}
          >
            ✕ {t('control.score.short.wrong', [mode.amount])}
          </LoggedButton>
          <LoggedButton
            location={`Control › Score strip › ${team.name} › Correct`}
            className={`${buttons['button']} ${buttons['large']} ${buttons['correct']}`}
            aria-label={t('control.score.button.correct_value', [mode.amount])}
            onClick={() => {
              judge(true, mode.amount, mode.dailyDoubleTeamId !== undefined)
            }}
          >
            ✓ {t('control.score.short.correct', [mode.amount])}
          </LoggedButton>
        </div>
      )}
      {menu.position !== undefined && (
        <ScoreContextMenu
          position={menu.position}
          teamName={team.name}
          onReset={() => {
            menu.close()
            send({ type: 'resetScore', teamId: team.id })
          }}
          onDismiss={menu.close}
        />
      )}
    </div>
  )
}

/** "Buzzed first", or the phone's status icon. */
function PhoneFlag({
  teamId,
  buzzer,
  buzzedFirst,
}: {
  readonly teamId: string
  readonly buzzer: BuzzerView
  readonly buzzedFirst: boolean
}) {
  if (buzzedFirst) {
    return <span className={styles['buzzedLabel']}>⚡ {t('control.team.buzzed_first')}</span>
  }
  if (buzzer.disconnectedTeamIds.includes(teamId)) {
    const label = t('control.team.disconnected')
    return (
      <span className={styles['phoneLost']} title={label} role="img" aria-label={label}>
        📵
      </span>
    )
  }
  if (buzzer.claimedTeamIds.includes(teamId)) {
    const label = t('control.buzzer.team.connected')
    return (
      <span className={styles['phoneOn']} title={label} role="img" aria-label={label}>
        📱
      </span>
    )
  }
  return null
}
