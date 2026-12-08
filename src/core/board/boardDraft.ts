// The editor's game (Macpardy `BoardDraft`): the type, `makeBoards`, and loading saved boards
// into a draft (`boardDraftFromBoards`, shape errors), which the board loader needs.

import type { Translate } from '../i18n/translator'
import type { OpenpardyBoard } from '../model/board'
import type { Category } from '../model/category'
import { makeQuestion } from '../model/question'
import { ROUND_DISPLAY_NAME_KEY, type RoundKind } from '../model/round'
import type { IdGenerator } from '../util/ids'
import type { DraftCategory, DraftFinalOpenpardy, DraftQuestion } from './draftModels'

export const CATEGORIES_PER_ROUND = 6
export const CLUES_PER_CATEGORY = 5

export interface BoardDraft {
  /** The game's name, saved in the file alongside the boards. */
  readonly title: string
  readonly round1Title: string
  readonly round1Categories: readonly DraftCategory[]
  /** Point value of each row in round 1, top to bottom. */
  readonly round1Values: readonly number[]
  readonly round2Title: string
  readonly round2Categories: readonly DraftCategory[]
  /** Point value of each row in round 2, top to bottom. */
  readonly round2Values: readonly number[]
  readonly finalTitle: string
  readonly finalOpenpardy: DraftFinalOpenpardy
}

interface MakeBoardsDeps {
  readonly t: Translate
  readonly newId: IdGenerator
}

/** The title a round gets when the user leaves it blank: the round's name. */
export function defaultRoundTitle(round: RoundKind, t: Translate): string {
  return t(ROUND_DISPLAY_NAME_KEY[round])
}

function boardTitle(title: string, round: RoundKind, t: Translate): string {
  const trimmed = title.trim()
  return trimmed === '' ? defaultRoundTitle(round, t) : trimmed
}

function makeCategories(drafts: readonly DraftCategory[], deps: MakeBoardsDeps): Category[] {
  return drafts.map((category, index) => {
    const title = category.title.trim()
    return {
      id: deps.newId(),
      title: title === '' ? deps.t('create.category_default_name', [index + 1]) : title,
      questions: category.questions.map((question) =>
        makeQuestion({
          id: deps.newId(),
          value: question.value,
          clue: question.clue.trim(),
          response: question.response.trim(),
          isDailyDouble: question.isDailyDouble,
          image: question.image,
        }),
      ),
    }
  })
}

/** The game's three boards. Text is trimmed; blank round and category names get a default. */
export function makeBoards(draft: BoardDraft, deps: MakeBoardsDeps): OpenpardyBoard[] {
  const finalCategory = draft.finalOpenpardy.category.trim()
  return [
    {
      id: deps.newId(),
      title: boardTitle(draft.round1Title, 'openpardy', deps.t),
      round: 'openpardy',
      categories: makeCategories(draft.round1Categories, deps),
    },
    {
      id: deps.newId(),
      title: boardTitle(draft.round2Title, 'doubleOpenpardy', deps.t),
      round: 'doubleOpenpardy',
      categories: makeCategories(draft.round2Categories, deps),
    },
    {
      id: deps.newId(),
      title: boardTitle(draft.finalTitle, 'finalOpenpardy', deps.t),
      round: 'finalOpenpardy',
      categories: [
        {
          id: deps.newId(),
          title:
            finalCategory === ''
              ? deps.t('create.final_openpardy.default_category')
              : finalCategory,
          questions: [
            makeQuestion({
              id: deps.newId(),
              value: 0,
              clue: draft.finalOpenpardy.clue.trim(),
              response: draft.finalOpenpardy.response.trim(),
            }),
          ],
        },
      ],
    },
  ]
}

/** The game title, trimmed. */
export function trimmedTitle(draft: BoardDraft): string {
  return draft.title.trim()
}

/**
 * Whether any clue has a picture to save. Decides between a `.json` board and a package when
 * saving an edited game.
 */
export function hasImages(draft: BoardDraft): boolean {
  return [...draft.round1Categories, ...draft.round2Categories].some((category) =>
    category.questions.some((question) => question.image?.data !== undefined),
  )
}

// MARK: - Loading existing boards

/**
 * Why a set of boards can't be shown in the editor. The editor has a fixed layout: one
 * Openpardy round and one Double Openpardy round, each 6 categories × 5 clues where every
 * category has the same point values, and one Final Openpardy clue.
 */
export type ShapeError =
  | { readonly kind: 'missingRound'; readonly round: RoundKind }
  | { readonly kind: 'duplicateRound'; readonly round: RoundKind }
  /** The round doesn't have `CATEGORIES_PER_ROUND` categories. */
  | { readonly kind: 'wrongCategoryCount'; readonly round: RoundKind; readonly found: number }
  /** The category doesn't have `CLUES_PER_CATEGORY` clues. */
  | {
      readonly kind: 'wrongClueCount'
      readonly round: RoundKind
      readonly category: string
      readonly found: number
    }
  /** A category's values (sorted) differ from the round's first category. */
  | {
      readonly kind: 'mismatchedValues'
      readonly round: RoundKind
      readonly category: string
      readonly expected: readonly number[]
      readonly found: readonly number[]
    }
  /** Final Openpardy must be exactly one category with one clue. */
  | { readonly kind: 'finalShape'; readonly categories: number; readonly questions: number }

export class ShapeErrorException extends Error {
  constructor(readonly error: ShapeError) {
    super(`board shape: ${error.kind}`)
    this.name = 'ShapeErrorException'
  }
}

/**
 * The board-title suffixes older editors added to the game title ("Trivia Night - Macpardy").
 * Only used to recover a game title from files saved before games had their own.
 */
export const LEGACY_TITLE_SUFFIXES: readonly string[] = [' - Macpardy', ' - Openpardy']

/** Recovers a game title for a file that didn't save one. */
export function gameTitleFromBoardTitle(boardTitle: string, fallback: string): string {
  const trimmed = boardTitle.trim()
  for (const suffix of LEGACY_TITLE_SUFFIXES) {
    if (trimmed.endsWith(suffix)) {
      const stripped = trimmed.slice(0, -suffix.length).trim()
      if (stripped !== '') return stripped
    }
  }
  const trimmedFallback = fallback.trim()
  return trimmedFallback === '' ? trimmed : trimmedFallback
}

function boardFor(round: RoundKind, boards: readonly OpenpardyBoard[]): OpenpardyBoard {
  const matches = boards.filter((board) => board.round === round)
  const [board] = matches
  if (board === undefined) throw new ShapeErrorException({ kind: 'missingRound', round })
  if (matches.length !== 1) throw new ShapeErrorException({ kind: 'duplicateRound', round })
  return board
}

const sameValues = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index])

/** One editor column per category, rows ordered by value. */
function draftCategories(board: OpenpardyBoard): {
  categories: DraftCategory[]
  values: readonly number[]
} {
  if (board.categories.length !== CATEGORIES_PER_ROUND) {
    throw new ShapeErrorException({
      kind: 'wrongCategoryCount',
      round: board.round,
      found: board.categories.length,
    })
  }
  let roundValues: readonly number[] | undefined
  const drafts: DraftCategory[] = []
  for (const category of board.categories) {
    if (category.questions.length !== CLUES_PER_CATEGORY) {
      throw new ShapeErrorException({
        kind: 'wrongClueCount',
        round: board.round,
        category: category.title,
        found: category.questions.length,
      })
    }
    // Sort by value, keeping file order for equal values (Array.prototype.sort is stable).
    const questions = [...category.questions].sort((a, b) => a.value - b.value)
    const values = questions.map((question) => question.value)
    if (roundValues !== undefined && !sameValues(roundValues, values)) {
      throw new ShapeErrorException({
        kind: 'mismatchedValues',
        round: board.round,
        category: category.title,
        expected: roundValues,
        found: values,
      })
    }
    roundValues ??= values
    drafts.push({
      id: category.id,
      title: category.title,
      questions: questions.map((question): DraftQuestion => ({
        value: question.value,
        clue: question.clue,
        response: question.response,
        isDailyDouble: question.isDailyDouble,
        ...(question.image === undefined ? {} : { image: question.image }),
      })),
    })
  }
  return { categories: drafts, values: roundValues ?? [] }
}

/**
 * Builds a draft from a saved game so it can be edited (Macpardy
 * `BoardDraft(boards:gameTitle:fallbackTitle:)`).
 *
 * `gameTitle` is the title saved in the file. Files saved before games had their own title
 * don't have one; the title is then round 1's title without the old " - Macpardy" suffix, or
 * failing that `fallbackTitle` (the file name).
 *
 * @throws ShapeErrorException if the boards don't fit the editor.
 */
export function boardDraftFromBoards(
  boards: readonly OpenpardyBoard[],
  gameTitle: string | undefined,
  fallbackTitle: string,
): BoardDraft {
  const single = boardFor('openpardy', boards)
  const double = boardFor('doubleOpenpardy', boards)
  const final = boardFor('finalOpenpardy', boards)

  const round1 = draftCategories(single)
  const round2 = draftCategories(double)

  const [finalCategory] = final.categories
  const [finalQuestion] = finalCategory?.questions ?? []
  if (
    final.categories.length !== 1 ||
    finalCategory === undefined ||
    finalCategory.questions.length !== 1 ||
    finalQuestion === undefined
  ) {
    throw new ShapeErrorException({
      kind: 'finalShape',
      categories: final.categories.length,
      questions: final.categories.reduce((sum, category) => sum + category.questions.length, 0),
    })
  }

  const savedTitle = gameTitle?.trim() ?? ''
  return {
    title: savedTitle === '' ? gameTitleFromBoardTitle(single.title, fallbackTitle) : savedTitle,
    round1Title: single.title,
    round1Categories: round1.categories,
    round1Values: round1.values,
    round2Title: double.title,
    round2Categories: round2.categories,
    round2Values: round2.values,
    finalTitle: final.title,
    finalOpenpardy: {
      category: finalCategory.title,
      clue: finalQuestion.clue,
      response: finalQuestion.response,
    },
  }
}
