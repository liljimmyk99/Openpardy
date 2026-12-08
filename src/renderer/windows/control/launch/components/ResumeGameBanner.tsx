import type { SavedGameSummary } from '../../../../../shared/ipc'
import buttons from '../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../components/shared/logging/LoggedButton'
import { t } from '../../../../i18n/t'
import styles from './ResumeGameBanner.module.css'

/** Offers the auto-saved game: its round and team count, Resume and Discard. */
export function ResumeGameBanner({
  saved,
  onResume,
  onDiscard,
}: {
  readonly saved: SavedGameSummary
  readonly onResume: () => void
  readonly onDiscard: () => void
}) {
  return (
    <section className={styles['banner']} aria-label={t('launch.resume.title')}>
      <span className={styles['icon']} aria-hidden="true">
        ↺
      </span>
      <div className={styles['text']}>
        <strong className={styles['title']}>{t('launch.resume.title')}</strong>
        <span className={styles['detail']}>
          {t('launch.resume.detail', [
            saved.roundTitle,
            saved.round + 1,
            saved.roundCount,
            saved.teamCount,
          ])}
        </span>
      </div>
      <LoggedButton
        location="Launch › Resume banner › Discard"
        className={`${buttons['button']} ${buttons['borderless']} ${buttons['destructive']}`}
        onClick={onDiscard}
      >
        {t('launch.resume.discard')}
      </LoggedButton>
      <LoggedButton
        location="Launch › Resume banner › Resume"
        className={`${buttons['button']} ${buttons['gold']} ${buttons['large']}`}
        onClick={onResume}
      >
        {t('launch.alert.resume_action')}
      </LoggedButton>
    </section>
  )
}
