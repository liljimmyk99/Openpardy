import { t } from '../../i18n/t'
import styles from './LaunchTitle.module.css'

/** The "OPENPARDY!" title block of the launch and waiting screens. */
export function LaunchTitle() {
  return <h1 className={styles['title']}>{t('launch.title')}</h1>
}
