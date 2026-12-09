import type { BuzzerView } from '../../../../../shared/ipc'
import { t } from '../../../../i18n/t'
import { DisplayJoinPanel } from './DisplayJoinPanel'
import styles from './Join.module.css'

/**
 * The join screen the host puts over any phase from the Buzzers popover or ⌘J (Macpardy
 * `joinScreenContent`), so late or dropped phones can join mid-game.
 */
export function JoinScreen({ buzzer }: { readonly buzzer: BuzzerView }) {
  return (
    <div className={styles['overlay']}>
      <h1 className={styles['title']}>{t('display.join_screen.title')}</h1>
      {buzzer.isRunning && buzzer.baseUrl !== undefined ? (
        <DisplayJoinPanel buzzer={buzzer} />
      ) : (
        <p className={styles['unavailable']}>{t('display.join_screen.unavailable')}</p>
      )}
    </div>
  )
}
