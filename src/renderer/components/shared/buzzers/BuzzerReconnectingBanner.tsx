import { t } from '../../../i18n/t'
import styles from './buzzers.module.css'

/** "Reconnecting to the buzzer server…" while a self-hosted server is unreachable. */
export function BuzzerReconnectingBanner() {
  return (
    <div className={styles['reconnecting']} role="status">
      <span className={styles['spinner']} aria-hidden="true" />
      {t('control.buzzer.reconnecting')}
    </div>
  )
}
