// The editor's game (Macpardy `BoardDraft`). Only the type and `makeBoards` for now, which
// `BoardDefaults` needs; loading boards into a draft (`fromBoards`, shape errors) is Phase 6.

import type { Translate } from '../i18n/translator'
import type { OpenpardyBoard } from '../model/board'
import type { Category } from '../model/category'
import { makeQuestion } from '../model/question'
import { ROUND_DISPLAY_NAME_KEY, type RoundKind } from '../model/round'
import type { IdGenerator } from '../util/ids'
import type { DraftCategory, DraftFinalOpenpardy } from './draftModels'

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
