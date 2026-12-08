import { t } from '../../../../i18n/t'
import styles from './ProgressDots.module.css'

/** Gold dots up to the current page, then dim ones (Macpardy `WalkthroughProgressDots`). */
export function ProgressDots({
  current,
  total,
}: {
  readonly current: number
  readonly total: number
}) {
  return (
    <div
      className={styles['dots']}
      role="img"
      aria-label={t('walkthrough.progress', [current + 1, total])}
    >
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={index <= current ? styles['on'] : styles['off']} />
      ))}
    </div>
  )
}
