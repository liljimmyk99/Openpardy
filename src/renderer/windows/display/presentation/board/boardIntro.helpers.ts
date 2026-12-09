// The board intro's schedule (Macpardy `BoardView+Intro`): category titles one by one, a
// pause, then every tile turns over, row by row. Pure, so the timing is tested here and the
// hook only runs it.
import {
  CATEGORY_INTERVAL_MS,
  CLUES_SETTLE_MS,
  PAUSE_BEFORE_CLUES_MS,
} from '../../../../components/shared/motion/motionTimings'

/** How much of the board the intro shows (Macpardy `BoardReveal`). */
export interface BoardReveal {
  readonly categoriesShown: number
  readonly cluesShown: boolean
}

export const REVEAL_HIDDEN: BoardReveal = { categoriesShown: 0, cluesShown: false }
export const REVEAL_COMPLETE: BoardReveal = {
  categoriesShown: Number.MAX_SAFE_INTEGER,
  cluesShown: true,
}

/** One step: `afterMs` after the previous one, show `reveal`. The last step finishes it. */
export interface BoardIntroStep {
  readonly afterMs: number
  readonly reveal: BoardReveal
}

export function boardIntroSteps(categoryCount: number): readonly BoardIntroStep[] {
  const steps: BoardIntroStep[] = []
  for (let shown = 1; shown <= categoryCount; shown += 1) {
    steps.push({
      afterMs: CATEGORY_INTERVAL_MS,
      reveal: { categoriesShown: shown, cluesShown: false },
    })
  }
  steps.push({
    afterMs: PAUSE_BEFORE_CLUES_MS,
    reveal: { categoriesShown: categoryCount, cluesShown: true },
  })
  steps.push({ afterMs: CLUES_SETTLE_MS, reveal: REVEAL_COMPLETE })
  return steps
}

/** The whole intro's length, for tests and logs. */
export function boardIntroDurationMs(categoryCount: number): number {
  return boardIntroSteps(categoryCount).reduce((total, step) => total + step.afterMs, 0)
}
