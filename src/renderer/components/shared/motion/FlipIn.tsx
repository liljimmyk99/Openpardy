import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { FLIP } from './motionTimings'
import { useShouldAnimate } from './useShouldAnimate'

/**
 * Turns its content to face the room as it appears (Macpardy `MacpardyMotion.flipIn`): a
 * quarter turn around the vertical axis with a fade. Key it by what it shows to flip again.
 */
export function FlipIn({ children }: { readonly children: ReactNode }) {
  const animates = useShouldAnimate()
  if (!animates) return <>{children}</>
  return (
    <motion.div
      style={{ transformPerspective: 1000 }}
      initial={{ rotateY: -90, opacity: 0 }}
      animate={{ rotateY: 0, opacity: 1 }}
      transition={FLIP}
    >
      {children}
    </motion.div>
  )
}
