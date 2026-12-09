import type { BuzzerView } from '../../../../../shared/ipc'
import { JoinQrCode } from '../../../../components/shared/buzzers/JoinQrCode'
import { t } from '../../../../i18n/t'
import styles from './Join.module.css'

/**
 * The QR code, page address and Game PIN on the TV (Macpardy `DisplayBuzzerJoinPanel`), with the
 * Android tip under them. The QR holds the full link, so scanning joins straight away.
 */
export function DisplayJoinPanel({ buzzer }: { readonly buzzer: BuzzerView }) {
  return (
    <div className={styles['panel']}>
      <div className={styles['details']}>
        {buzzer.qrDataUrl !== undefined && (
          <div className={styles['qrBox']}>
            <JoinQrCode src={buzzer.qrDataUrl} size={320} />
          </div>
        )}
        <div className={styles['text']}>
          <span className={styles['scan']}>{t('display.setup.buzzer.scan')}</span>
          <div className={styles['group']}>
            <span className={styles['caption']}>{t('display.setup.buzzer.or_visit')}</span>
            <span className={styles['url']}>{buzzer.baseUrl}</span>
          </div>
          <div className={styles['group']}>
            <span className={styles['caption']}>{t('display.setup.buzzer.join_code')}</span>
            <span className={styles['pin']}>{buzzer.joinCode}</span>
          </div>
        </div>
      </div>
      {/* Chrome on Android can't reach the computer until the phone allows it. */}
      <span className={styles['tip']}>ⓘ {t('display.setup.buzzer.android_tip')}</span>
    </div>
  )
}
