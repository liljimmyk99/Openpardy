import { LaunchTitle } from '../../components/shared/LaunchTitle'
import { t } from '../../i18n/t'
import styles from './WaitingForGame.module.css'

/** What the Display shows before a game is picked (Macpardy `WaitingForGameView`). */
export function WaitingForGame() {
  return (
    <main className={styles['root']}>
      <LaunchTitle />
      <p className={styles['message']}>{t('display.waiting_for_game')}</p>
    </main>
  )
}
