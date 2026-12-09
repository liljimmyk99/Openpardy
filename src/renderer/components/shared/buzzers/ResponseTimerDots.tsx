import { t } from '../../../i18n/t'
import styles from './buzzers.module.css'

/**
 * One dot per second of the response time (Macpardy `ResponseTimerDots`). Dots on the right
 * stay lit longest. `hidden` keeps the space so a scoreboard doesn't jump.
 */
export function ResponseTimerDots({
  lit,
  total,
  dotSize = 12,
  hidden = false,
}: {
  readonly lit: number
  readonly total: number
  readonly dotSize?: number
  readonly hidden?: boolean
}) {
  const count = Math.max(total, 0)
  return (
    <span
      className={`${styles['dots']} ${hidden ? styles['hidden'] : ''}`}
      style={{ gap: dotSize * 0.6 }}
      role={hidden ? undefined : 'img'}
      aria-hidden={hidden}
      aria-label={hidden ? undefined : t('common.response_timer.seconds_left', [lit])}
    >
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className={`${styles['dot']} ${index >= count - lit ? '' : styles['dotOff']}`}
          style={{ width: dotSize, height: dotSize }}
        />
      ))}
    </span>
  )
}
