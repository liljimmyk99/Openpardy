import { motion } from 'motion/react'
import { DAILY_DOUBLE_FLASH } from '../../../../components/shared/motion/motionTimings'
import { useShouldAnimate } from '../../../../components/shared/motion/useShouldAnimate'
import { t } from '../../../../i18n/t'
import shared from '../Presentation.module.css'
import styles from './DailyDoubleView.module.css'

/**
 * "DAILY DOUBLE" while the host takes the wager (Macpardy `DailyDoubleView`). With animations
 * on, a gold burst fades out behind the title as it springs in with a tilt and a glow.
 */
export function DailyDoubleView() {
  const animates = useShouldAnimate()
  const title = t('display.daily_double.title')
  return (
    <div className={`${shared['cluePanel']} ${styles['panel']}`}>
      {animates && (
        // Macpardy `DailyDoubleFlash`.
        <motion.div
          className={styles['flash']}
          aria-hidden="true"
          initial={{ opacity: 1, scale: 0.4 }}
          animate={{ opacity: 0, scale: 1.6 }}
          transition={DAILY_DOUBLE_FLASH}
        />
      )}
      {animates ? (
        // Macpardy `DailyDoubleTitle`'s keyframes (`DailyDoubleMotion`), about 1.5 s.
        <motion.h1
          className={styles['title']}
          initial={{ scale: 0.1, rotate: 0, '--glow': 0 }}
          animate={{
            scale: [0.1, 1.25, 1],
            rotate: [0, -6, 4, 0],
            '--glow': [0, 1, 0.3],
          }}
          transition={{
            scale: { duration: 1.1, times: [0, 0.55, 1], ease: ['backOut', 'easeInOut'] },
            rotate: { duration: 1.1, times: [0, 0.27, 0.64, 1], ease: 'easeInOut' },
            '--glow': { duration: 1.5, times: [0, 0.4, 1], ease: 'linear' },
          }}
        >
          {title}
        </motion.h1>
      ) : (
        <h1 className={styles['title']}>{title}</h1>
      )}
    </div>
  )
}
