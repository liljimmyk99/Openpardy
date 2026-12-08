import type { GameTimerState } from '../../../../../core/game/gameTimer'
import { useTimerRemaining } from '../../../../hooks/useTimerRemaining'
import styles from './Countdown.module.css'

/** The question timer's seconds in gold (Macpardy `TimerView` / `CountdownView`). */
export function Countdown({ timer }: { readonly timer: GameTimerState }) {
  // Whole seconds, cut down as Swift's `Int(remainingTime)` does.
  const seconds = Math.floor(useTimerRemaining(timer) / 1000)
  return (
    <span className={styles['countdown']} role="timer">
      {seconds}
    </span>
  )
}
