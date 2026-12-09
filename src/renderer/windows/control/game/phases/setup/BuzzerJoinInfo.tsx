import type { Team } from '../../../../../../core/model/team'
import type { BuzzerView } from '../../../../../../shared/ipc'
import { BuzzerReconnectingBanner } from '../../../../../components/shared/buzzers/BuzzerReconnectingBanner'
import { JoinQrCode } from '../../../../../components/shared/buzzers/JoinQrCode'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { connectedTeamCount } from '../../components/buzzerStatus/buzzerStatus.helpers'
import styles from './SetupPhase.module.css'

/**
 * How phones join, in the setup side panel (Macpardy `BuzzerJoinInfoView`): QR code, Game PIN,
 * the copyable link, how many teams have a phone, and the Android tip.
 */
export function BuzzerJoinInfo({
  buzzer,
  teams,
}: {
  readonly buzzer: BuzzerView
  readonly teams: readonly Team[]
}) {
  return (
    <div className={styles['joinInfo']}>
      {buzzer.isReconnecting && <BuzzerReconnectingBanner />}
      {buzzer.isRunning && buzzer.baseUrl !== undefined ? (
        <>
          {buzzer.qrDataUrl !== undefined && <JoinQrCode src={buzzer.qrDataUrl} size={200} />}
          <div className={styles['joinCode']}>
            <span className={styles['joinCaption']}>{t('control.setup.buzzer.join_code')}</span>
            <span className={styles['joinPin']} data-join-pin>
              {buzzer.joinCode}
            </span>
          </div>
          <LoggedButton
            location="Control › Setup › Copy join link"
            className={buttons['button']}
            title={t('control.setup.buzzer.copy_url')}
            onClick={() => {
              // Copies the full link (with the PIN) so it joins straight away.
              send({ type: 'buzzerCopyJoinLink' })
            }}
          >
            <span className={styles['joinLink']}>{buzzer.baseUrl}</span>⧉
          </LoggedButton>
          <span className={styles['hint']}>
            {t('control.setup.buzzer.teams_with_phone', [
              connectedTeamCount(teams, buzzer),
              teams.length,
            ])}
          </span>
          {/* Chrome on Android can't reach the computer until the phone allows it. */}
          <span className={styles['androidTip']}>ⓘ {t('control.setup.buzzer.android_tip')}</span>
        </>
      ) : buzzer.startError !== undefined ? (
        <div className={styles['joinError']} role="alert">
          ⚠ {t('control.setup.buzzer.error', [buzzer.startError])}
          <LoggedButton
            location="Control › Setup › Restart buzzers"
            className={buttons['button']}
            onClick={() => {
              send({ type: 'buzzerRestart' })
            }}
          >
            {t('control.buzzer.retry')}
          </LoggedButton>
        </div>
      ) : (
        <span className={styles['hint']} role="status">
          {t('control.setup.buzzer.starting')}
        </span>
      )}
    </div>
  )
}
