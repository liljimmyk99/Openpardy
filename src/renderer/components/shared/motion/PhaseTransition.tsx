import { AnimatePresence, motion, type TargetAndTransition, type Transition } from 'motion/react'
import type { ReactNode } from 'react'
import { FLIP, QUICK } from './motionTimings'
import styles from './PhaseTransition.module.css'
import { useShouldAnimate } from './useShouldAnimate'

/** How a screen comes and goes (Macpardy `PresentationView+Extension` transitions). */
export type PhaseMotion = 'fade' | 'flip' | 'scale' | 'slide'

interface MotionStyle {
  readonly initial: TargetAndTransition
  readonly exit: TargetAndTransition
  readonly enter: Transition
}

const MOTIONS: Readonly<Record<PhaseMotion, MotionStyle>> = {
  fade: { initial: { opacity: 0 }, exit: { opacity: 0 }, enter: QUICK },
  // The clue turns to face the room; it fades on the way out.
  flip: { initial: { opacity: 0, rotateY: -90 }, exit: { opacity: 0 }, enter: FLIP },
  scale: { initial: { opacity: 0, scale: 0.2 }, exit: { opacity: 0, scale: 0.2 }, enter: QUICK },
  slide: { initial: { opacity: 0, x: '100%' }, exit: { opacity: 0, x: '100%' }, enter: QUICK },
}

/**
 * The Display's phase content, animated in and out when it changes (`phaseKey`). The leaving
 * screen stays on top of the coming one while it goes. Without animations it just swaps.
 */
export function PhaseTransition({
  phaseKey,
  motion: kind,
  children,
}: {
  readonly phaseKey: string
  readonly motion: PhaseMotion
  readonly children: ReactNode
}) {
  const animates = useShouldAnimate()
  if (!animates) {
    return (
      <div key={phaseKey} className={styles['layer']}>
        {children}
      </div>
    )
  }
  const style = MOTIONS[kind]
  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={phaseKey}
        className={styles['layer']}
        style={{ transformPerspective: 1000 }}
        initial={style.initial}
        animate={{ opacity: 1, rotateY: 0, scale: 1, x: 0, transition: style.enter }}
        exit={{ ...style.exit, transition: QUICK }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}
