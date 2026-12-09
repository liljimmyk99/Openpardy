import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useRef } from 'react'
import { SCORE_FLASH_MS, SCORE_PULSE } from '../../../../components/shared/motion/motionTimings'
import { useShouldAnimate } from '../../../../components/shared/motion/useShouldAnimate'
import styles from './Scoreboard.module.css'

/**
 * A team's score (Macpardy `TeamScoreContent`). With animations on, the number rolls to its new
 * value and flashes gold when it rises or red when it falls, then settles back.
 */
export function AnimatedScore({ score }: { readonly score: number }) {
  const animates = useShouldAnimate()
  const value = useMotionValue(score)
  const shown = useTransform(value, (latest) => Math.round(latest))
  const element = useRef<HTMLSpanElement>(null)
  const previous = useRef(score)

  useEffect(() => {
    const from = previous.current
    previous.current = score
    if (from === score) return
    if (!animates) {
      value.set(score)
      return
    }
    const roll = animate(value, score, SCORE_PULSE)
    const node = element.current
    if (node === null)
      return () => {
        roll.stop()
      }
    node.dataset['pulse'] = score > from ? 'up' : 'down'
    const settle = setTimeout(() => {
      delete node.dataset['pulse']
    }, SCORE_FLASH_MS)
    return () => {
      roll.stop()
      clearTimeout(settle)
      value.set(score)
      delete node.dataset['pulse']
    }
  }, [score, animates, value])

  return (
    <motion.span ref={element} className={styles['score']}>
      {shown}
    </motion.span>
  )
}
