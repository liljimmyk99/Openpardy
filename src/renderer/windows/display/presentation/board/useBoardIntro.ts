import { useEffect, useState } from 'react'
import { send } from '../../../../hooks/useApp'
import { useLog } from '../../../../logging/LogContext'
import {
  boardIntroSteps,
  REVEAL_COMPLETE,
  REVEAL_HIDDEN,
  type BoardReveal,
} from './boardIntro.helpers'

/**
 * Runs the board intro when the game asks for one (`boardIntroPending`) and the Display
 * animates, then tells main it finished so it isn't replayed. Without animations the board is
 * shown whole and the intro counts as done. `introKey` restarts it for a new round.
 */
export function useBoardIntro(
  pending: boolean,
  animates: boolean,
  categoryCount: number,
  introKey: string,
): BoardReveal {
  const plays = pending && animates
  // Hidden from the first frame, so the board doesn't flash up before the intro.
  const [progress, setProgress] = useState<{ key: string; reveal: BoardReveal }>({
    key: introKey,
    reveal: REVEAL_HIDDEN,
  })
  const logger = useLog()

  useEffect(() => {
    if (!pending) return
    if (!animates) {
      send({ type: 'finishBoardIntro' })
      return
    }
    logger.state(`Board intro started (${String(categoryCount)} categories)`)
    const timers: ReturnType<typeof setTimeout>[] = []
    let at = 0
    for (const step of boardIntroSteps(categoryCount)) {
      at += step.afterMs
      timers.push(
        setTimeout(() => {
          setProgress({ key: introKey, reveal: step.reveal })
          if (step.reveal === REVEAL_COMPLETE) send({ type: 'finishBoardIntro' })
        }, at),
      )
    }
    return () => {
      for (const timer of timers) clearTimeout(timer)
    }
  }, [pending, animates, categoryCount, introKey, logger])

  if (!plays) return REVEAL_COMPLETE
  return progress.key === introKey ? progress.reveal : REVEAL_HIDDEN
}
