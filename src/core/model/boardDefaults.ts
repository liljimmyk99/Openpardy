// The content every new board starts with: the single definition shared by the editor, the
// CSV template and the checks that tell whether a field still holds default text. A new board
// built from these values is complete and playable as it is.

import { CATEGORIES_PER_ROUND, defaultRoundTitle, type BoardDraft } from '../board/boardDraft'
import type { DraftCategory, DraftFinalOpenpardy } from '../board/draftModels'
import type { Translate } from '../i18n/translator'
import type { IdGenerator } from '../util/ids'

export const ROUND1_VALUES: readonly number[] = [200, 400, 600, 800, 1000]
export const ROUND2_VALUES: readonly number[] = [400, 800, 1200, 1600, 2000]

/** `round` is 1 or 2 everywhere below. */
export type DefaultRound = 1 | 2

export const gameTitle = (t: Translate): string => t('defaults.game_title')

export const roundTitle = (round: DefaultRound, t: Translate): string =>
  t('defaults.round_title', [round])

/** `number` is the category's 1-based position in its round. */
export const categoryTitle = (number: number, t: Translate): string =>
  t('defaults.category_title', [number])

export const clue = (category: number, value: number, t: Translate): string =>
  t('defaults.clue', [category, String(value)])

export const answer = (category: number, value: number, t: Translate): string =>
  t('defaults.answer', [category, String(value)])

export const finalCategory = (t: Translate): string => t('defaults.final.category')
export const finalClue = (t: Translate): string => t('defaults.final.clue')
export const finalAnswer = (t: Translate): string => t('defaults.final.answer')

export interface GridPosition {
  readonly category: number
  readonly row: number
}

/**
 * Daily Doubles a new board starts with, as (category, row) positions counted from 0. One in
 * round 1 and two in round 2, in different categories.
 */
export function dailyDoublePositions(round: DefaultRound): readonly GridPosition[] {
  return round === 1
    ? [{ category: 1, row: 2 }]
    : [
        { category: 1, row: 2 },
        { category: 4, row: 4 },
      ]
}

interface DefaultsDeps {
  readonly t: Translate
  readonly newId: IdGenerator
}

/** A round's categories filled with the defaults. */
export function makeCategories(round: DefaultRound, deps: DefaultsDeps): DraftCategory[] {
  const values = round === 1 ? ROUND1_VALUES : ROUND2_VALUES
  const dailyDoubles = dailyDoublePositions(round)
  return Array.from({ length: CATEGORIES_PER_ROUND }, (_, categoryIndex) => ({
    id: deps.newId(),
    title: categoryTitle(categoryIndex + 1, deps.t),
    questions: values.map((value, row) => ({
      value,
      clue: clue(categoryIndex + 1, value, deps.t),
      response: answer(categoryIndex + 1, value, deps.t),
      isDailyDouble: dailyDoubles.some(
        (position) => position.category === categoryIndex && position.row === row,
      ),
    })),
  }))
}

export function makeFinalOpenpardy(t: Translate): DraftFinalOpenpardy {
  return { category: finalCategory(t), clue: finalClue(t), response: finalAnswer(t) }
}

/** A complete new game. */
export function makeDraft(deps: DefaultsDeps): BoardDraft {
  return {
    title: gameTitle(deps.t),
    round1Title: roundTitle(1, deps.t),
    round1Categories: makeCategories(1, deps),
    round1Values: ROUND1_VALUES,
    round2Title: roundTitle(2, deps.t),
    round2Categories: makeCategories(2, deps),
    round2Values: ROUND2_VALUES,
    finalTitle: defaultRoundTitle('finalOpenpardy', deps.t),
    finalOpenpardy: makeFinalOpenpardy(deps.t),
  }
}
