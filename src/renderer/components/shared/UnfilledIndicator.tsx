import type { ReactNode } from 'react'
import { t } from '../../i18n/t'
import styles from './UnfilledIndicator.module.css'

/**
 * Outlines `children` and shows a warning icon while the field is empty or still holds its
 * default text (Macpardy `.unfilledIndicator`).
 */
export function UnfilledIndicator({
  isUnfilled,
  radius = 6,
  iconAlignment = 'trailing',
  className,
  children,
}: {
  readonly isUnfilled: boolean
  readonly radius?: number
  readonly iconAlignment?: 'leading' | 'trailing'
  readonly className?: string | undefined
  readonly children: ReactNode
}) {
  const classes = [styles['wrapper'], isUnfilled ? styles['unfilled'] : '', className ?? '']
  return (
    <div className={classes.join(' ')} style={{ borderRadius: radius }}>
      {children}
      {isUnfilled && (
        <span
          className={`${styles['icon']} ${iconAlignment === 'leading' ? styles['leading'] : ''}`}
          role="img"
          aria-label={t('create.unfilled.accessibility')}
          data-testid="unfilled-icon"
        >
          ⓘ
        </span>
      )}
    </div>
  )
}
