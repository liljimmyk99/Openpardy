import { useEffect, useState } from 'react'
import type { GameTimerState } from '../../core/game/gameTimer'
import { remainingMs } from '../windows/control/game/controlView.helpers'

/**
 * Milliseconds left on a game timer, redrawn every frame while it runs. Main sends only the
 * anchor (start, pause, reset, added time); the countdown is drawn here.
 */
export function useTimerRemaining(timer: GameTimerState): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!timer.running) return
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [timer.running, timer.anchorAt])
  return remainingMs(timer, timer.running ? Math.max(now, timer.anchorAt) : now)
}
