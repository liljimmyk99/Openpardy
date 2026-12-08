import { t } from '../../../../i18n/t'
import shared from '../Presentation.module.css'
import styles from './DailyDoubleView.module.css'

/** "DAILY DOUBLE" while the host takes the wager (Macpardy `DailyDoubleView`, without motion). */
export function DailyDoubleView() {
  return (
    <div className={shared['cluePanel']}>
      <h1 className={styles['title']}>{t('display.daily_double.title')}</h1>
    </div>
  )
}
