// Port of Macpardy's BoardDefaultsTests.
import { describe, expect, it } from 'vitest'
import { makeBoards } from '../board/boardDraft'
import type { DraftCategory } from '../board/draftModels'
import { testTranslate as t } from '../game/testing'
import { sequentialIds } from '../util/ids'
import {
  answer,
  categoryTitle,
  clue,
  finalAnswer,
  finalCategory,
  finalClue,
  gameTitle,
  makeDraft,
  roundTitle,
} from './boardDefaults'

const deps = () => ({ t, newId: sequentialIds() })

describe('BoardDefaultsTests', () => {
  it('default text follows the issue format', () => {
    expect(gameTitle(t)).toBe('Untitled Game')
    expect(roundTitle(2, t)).toBe('Round 2')
    expect(categoryTitle(3, t)).toBe('Category 3')
    expect(clue(2, 400, t)).toBe('Category 2 · $400 question')
    expect(answer(2, 400, t)).toBe('Category 2 · $400 answer')
    expect(finalCategory(t)).toBe('Final Jeopardy Category')
    expect(finalClue(t)).toBe('Final Jeopardy Question')
    expect(finalAnswer(t)).toBe('Final Jeopardy Answer')
  })

  it('new draft is a full grid with standard values', () => {
    const draft = makeDraft(deps())
    expect(draft.round1Categories).toHaveLength(6)
    expect(draft.round2Categories).toHaveLength(6)
    for (const category of draft.round1Categories) {
      expect(category.questions.map((q) => q.value)).toEqual([200, 400, 600, 800, 1000])
    }
    for (const category of draft.round2Categories) {
      expect(category.questions.map((q) => q.value)).toEqual([400, 800, 1200, 1600, 2000])
    }
    expect(draft.title).toBe('Untitled Game')
    expect(draft.round1Title).toBe('Round 1')
    expect(draft.round2Title).toBe('Round 2')
    expect(draft.finalTitle).toBe('Final Openpardy')
  })

  it('daily doubles are placed in different categories', () => {
    const draft = makeDraft(deps())
    const doubles = (categories: readonly DraftCategory[]) =>
      categories.flatMap((category, index) =>
        category.questions.filter((q) => q.isDailyDouble).map(() => index),
      )
    expect(doubles(draft.round1Categories)).toHaveLength(1)
    const round2 = doubles(draft.round2Categories)
    expect(round2).toHaveLength(2)
    expect(new Set(round2).size).toBe(2)
  })

  it('new draft builds complete boards', () => {
    const boards = makeBoards(makeDraft(deps()), deps())
    expect(boards).toHaveLength(3)
    expect(boards.map((board) => board.round)).toEqual([
      'openpardy',
      'doubleOpenpardy',
      'finalOpenpardy',
    ])
    const clues = boards.flatMap((board) => board.categories.flatMap((c) => c.questions))
    expect(clues.every((q) => q.clue !== '' && q.response !== '')).toBe(true)
  })
})
