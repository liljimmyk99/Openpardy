import { describe, expect, it } from 'vitest'
import { boardIntroDurationMs, boardIntroSteps, REVEAL_COMPLETE } from './boardIntro.helpers'

describe('boardIntroSteps', () => {
  it('shows the categories 0.8 s apart, then the clues after 0.6 s, then finishes 1 s later', () => {
    const steps = boardIntroSteps(3)
    expect(steps).toEqual([
      { afterMs: 800, reveal: { categoriesShown: 1, cluesShown: false } },
      { afterMs: 800, reveal: { categoriesShown: 2, cluesShown: false } },
      { afterMs: 800, reveal: { categoriesShown: 3, cluesShown: false } },
      { afterMs: 600, reveal: { categoriesShown: 3, cluesShown: true } },
      { afterMs: 1000, reveal: REVEAL_COMPLETE },
    ])
  })

  it('takes 6 × 0.8 + 0.6 + 1 s for a six-category board', () => {
    expect(boardIntroDurationMs(6)).toBe(6 * 800 + 600 + 1000)
  })
})
