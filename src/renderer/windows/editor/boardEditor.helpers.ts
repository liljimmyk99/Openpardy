// Derived values for the board editor: editing one field of the draft, tile states, the save
// format, and the texts of the unfilled-fields summary and warning.

import { hasImages, type BoardDraft } from '../../../core/board/boardDraft'
import { draftsEqual } from '../../../core/board/draftEquality'
import {
  isDraftQuestionComplete,
  type DraftCategory,
  type DraftQuestion,
} from '../../../core/board/draftModels'
import {
  containsField,
  fieldCountInRound,
  FINAL_ROUND_INDEX,
  groupedByArea,
  type UnfilledField,
} from '../../../core/board/unfilledField'
import type { Translate } from '../../../core/i18n/translator'
import type { EditorSaveFormat } from '../../../shared/ipc'

/** The two board rounds the grid shows. */
export type BoardRoundIndex = 0 | 1
/** 0 and 1 are the board rounds, 2 is Final. */
export type EditorRoundIndex = BoardRoundIndex | 2

export interface QuestionPosition {
  readonly round: BoardRoundIndex
  readonly category: number
  readonly row: number
}

const categoriesKey = (round: BoardRoundIndex) =>
  round === 0 ? ('round1Categories' as const) : ('round2Categories' as const)

export function roundCategories(
  draft: BoardDraft,
  round: BoardRoundIndex,
): readonly DraftCategory[] {
  return draft[categoriesKey(round)]
}

export function questionAt(draft: BoardDraft, at: QuestionPosition): DraftQuestion | undefined {
  return roundCategories(draft, at.round)[at.category]?.questions[at.row]
}

/** A copy of the draft with one question changed. */
export function updateQuestion(
  draft: BoardDraft,
  at: QuestionPosition,
  change: (question: DraftQuestion) => DraftQuestion,
): BoardDraft {
  const key = categoriesKey(at.round)
  return {
    ...draft,
    [key]: draft[key].map((category, c) =>
      c !== at.category
        ? category
        : {
            ...category,
            questions: category.questions.map((question, q) =>
              q === at.row ? change(question) : question,
            ),
          },
    ),
  }
}

/** A copy of the draft with one category renamed. */
export function updateCategoryTitle(
  draft: BoardDraft,
  round: BoardRoundIndex,
  category: number,
  title: string,
): BoardDraft {
  const key = categoriesKey(round)
  return {
    ...draft,
    [key]: draft[key].map((existing, c) => (c === category ? { ...existing, title } : existing)),
  }
}

/** The title field of a round. */
export function roundTitle(draft: BoardDraft, round: EditorRoundIndex): string {
  return round === 0 ? draft.round1Title : round === 1 ? draft.round2Title : draft.finalTitle
}

export function withRoundTitle(
  draft: BoardDraft,
  round: EditorRoundIndex,
  title: string,
): BoardDraft {
  if (round === 0) return { ...draft, round1Title: title }
  if (round === 1) return { ...draft, round2Title: title }
  return { ...draft, finalTitle: title }
}

/** Without the picture: `{ ...question, image: undefined }` isn't allowed with exact optionals. */
export function withoutImage(question: DraftQuestion): DraftQuestion {
  return {
    value: question.value,
    clue: question.clue,
    response: question.response,
    isDailyDouble: question.isDailyDouble,
  }
}

export type TileStatus = 'complete' | 'incomplete' | 'defaultText'

/**
 * A tile is complete when its clue and response are filled in and neither is unfilled. A
 * filled tile that still has default text says so.
 */
export function tileStatus(
  question: DraftQuestion,
  fields: readonly UnfilledField[],
  at: QuestionPosition,
): TileStatus {
  const where = { round: at.round, category: at.category, row: at.row }
  const unfilled = containsField(fields, 'clue', where) || containsField(fields, 'answer', where)
  if (!isDraftQuestionComplete(question)) return 'incomplete'
  return unfilled ? 'defaultText' : 'complete'
}

export function tileIsUnfilled(fields: readonly UnfilledField[], at: QuestionPosition): boolean {
  const where = { round: at.round, category: at.category, row: at.row }
  return containsField(fields, 'clue', where) || containsField(fields, 'answer', where)
}

/**
 * New games are always saved as packages. An edited game is saved as `.json`, or as a package
 * when any clue has a picture.
 */
export function saveFormat(draft: BoardDraft, isExisting: boolean): EditorSaveFormat {
  return isExisting && !hasImages(draft) ? 'json' : 'package'
}

/** Only edits of existing boards count as unsaved (a new game never asks on close). */
export function hasUnsavedEdits(draft: BoardDraft, savedDraft: BoardDraft | undefined): boolean {
  return savedDraft !== undefined && !draftsEqual(draft, savedDraft)
}

export function unfilledCountText(count: number, t: Translate): string {
  return t(count === 1 ? 'create.unfilled.count.one' : 'create.unfilled.count.other', [count])
}

/** "Game: 1 · Round 1: 67 · Round 2: 67 · Final: 3"; the game part only when it's not 0. */
export function unfilledBreakdown(fields: readonly UnfilledField[], t: Translate): string {
  const game = fields.filter((field) => field.round === undefined).length
  const parts = [
    ...(game > 0 ? [t('create.unfilled.breakdown.game', [game])] : []),
    t('create.unfilled.breakdown.round1', [fieldCountInRound(fields, 0)]),
    t('create.unfilled.breakdown.round2', [fieldCountInRound(fields, 1)]),
    t('create.unfilled.breakdown.final', [fieldCountInRound(fields, FINAL_ROUND_INDEX)]),
  ]
  return parts.join(' · ')
}

/** At most this many areas are listed in the warning before "…and N more places". */
export const UNFILLED_ALERT_AREA_LIMIT = 12

/** The lines of the "Some fields still have default text" warning. */
export function unfilledAlertLines(fields: readonly UnfilledField[], t: Translate): string[] {
  const groups = groupedByArea(fields, t)
  const lines = [
    unfilledCountText(fields.length, t),
    ...groups.slice(0, UNFILLED_ALERT_AREA_LIMIT).map((group) => `• ${group.area}: ${group.count}`),
  ]
  const more = groups.length - UNFILLED_ALERT_AREA_LIMIT
  if (more > 0) lines.push(t('create.unfilled.alert.more', [more]))
  return lines
}

/** A new picture's place in the package: `images/<uuid>.<ext>`. */
export function newImagePath(uuid: string, fileExtension: string): string {
  return `images/${uuid.toLowerCase()}.${fileExtension}`
}
