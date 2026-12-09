// Fields in the editor that are empty or still hold their default text (Macpardy
// `UnfilledField`). The editor outlines them, counts them, and warns before saving.

import type { Translate } from '../i18n/translator'
import {
  answer,
  categoryTitle,
  clue,
  finalAnswer,
  finalCategory,
  finalClue,
  gameTitle,
  roundTitle,
} from '../model/boardDefaults'
import type { BoardDraft } from './boardDraft'

export type UnfilledKind =
  | 'gameTitle'
  | 'roundTitle'
  | 'category'
  | 'clue'
  | 'answer'
  | 'finalCategory'
  | 'finalClue'
  | 'finalAnswer'

export interface UnfilledField {
  readonly kind: UnfilledKind
  /** 0 and 1 for the two board rounds, 2 for Final. Missing for the game title. */
  readonly round?: number
  /** 0-based column, for category, clue and answer fields. */
  readonly category?: number
  /** 0-based row, for clue and answer fields. */
  readonly row?: number
  /** Point value, for clue and answer fields. */
  readonly value?: number
}

/** The index of the Final round in `UnfilledField.round`. */
export const FINAL_ROUND_INDEX = 2

export function unfilledFieldId(field: UnfilledField): string {
  return `${field.kind}-${field.round ?? -1}-${field.category ?? -1}-${field.row ?? -1}`
}

/** True when the text is empty or equals its default, both compared after trimming. */
export function isUnfilled(text: string, defaultText: string): boolean {
  const trimmed = text.trim()
  return trimmed === '' || trimmed === defaultText.trim()
}

/** The unfilled fields, in the order they appear in the editor. Final's round title isn't checked. */
export function unfilledFields(draft: BoardDraft, t: Translate): UnfilledField[] {
  const fields: UnfilledField[] = []
  if (isUnfilled(draft.title, gameTitle(t))) fields.push({ kind: 'gameTitle' })

  const rounds = [
    { title: draft.round1Title, categories: draft.round1Categories },
    { title: draft.round2Title, categories: draft.round2Categories },
  ] as const
  rounds.forEach(({ title, categories }, round) => {
    if (isUnfilled(title, roundTitle(round === 0 ? 1 : 2, t))) {
      fields.push({ kind: 'roundTitle', round })
    }
    categories.forEach((category, categoryIndex) => {
      if (isUnfilled(category.title, categoryTitle(categoryIndex + 1, t))) {
        fields.push({ kind: 'category', round, category: categoryIndex })
      }
      category.questions.forEach((question, row) => {
        const at = { round, category: categoryIndex, row, value: question.value }
        if (isUnfilled(question.clue, clue(categoryIndex + 1, question.value, t))) {
          fields.push({ kind: 'clue', ...at })
        }
        if (isUnfilled(question.response, answer(categoryIndex + 1, question.value, t))) {
          fields.push({ kind: 'answer', ...at })
        }
      })
    })
  })

  const final = draft.finalOpenpardy
  if (isUnfilled(final.category, finalCategory(t))) {
    fields.push({ kind: 'finalCategory', round: FINAL_ROUND_INDEX })
  }
  if (isUnfilled(final.clue, finalClue(t))) {
    fields.push({ kind: 'finalClue', round: FINAL_ROUND_INDEX })
  }
  if (isUnfilled(final.response, finalAnswer(t))) {
    fields.push({ kind: 'finalAnswer', round: FINAL_ROUND_INDEX })
  }
  return fields
}

/** Whether the list has a field of this kind at exactly this place (missing parts must match). */
export function containsField(
  fields: readonly UnfilledField[],
  kind: UnfilledKind,
  at: { readonly round?: number; readonly category?: number; readonly row?: number } = {},
): boolean {
  return fields.some(
    (field) =>
      field.kind === kind &&
      field.round === at.round &&
      field.category === at.category &&
      field.row === at.row,
  )
}

/** Fields in a round (0, 1, or 2 for Final), not counting the game title. */
export function fieldCountInRound(fields: readonly UnfilledField[], round: number): number {
  return fields.filter((field) => field.round === round).length
}

/** Where the field is, e.g. "Round 1, category 2, $400 clue". */
export function fieldLocation(field: UnfilledField, t: Translate): string {
  const round = (field.round ?? 0) + 1
  const category = (field.category ?? 0) + 1
  const value = String(field.value ?? 0)
  switch (field.kind) {
    case 'gameTitle':
      return t('create.unfilled.location.game_title')
    case 'roundTitle':
      return t('create.unfilled.location.round_title', [round])
    case 'category':
      return t('create.unfilled.location.category', [round, category])
    case 'clue':
      return t('create.unfilled.location.clue', [round, category, value])
    case 'answer':
      return t('create.unfilled.location.answer', [round, category, value])
    case 'finalCategory':
      return t('create.unfilled.location.final_category')
    case 'finalClue':
      return t('create.unfilled.location.final_clue')
    case 'finalAnswer':
      return t('create.unfilled.location.final_answer')
  }
}

/** The part of the game the field is in, used to group the warning. */
export function fieldArea(field: UnfilledField, t: Translate): string {
  const round = (field.round ?? 0) + 1
  switch (field.kind) {
    case 'gameTitle':
      return t('create.unfilled.area.game')
    case 'roundTitle':
      return t('create.unfilled.area.round', [round])
    case 'category':
    case 'clue':
    case 'answer':
      return t('create.unfilled.area.category', [round, (field.category ?? 0) + 1])
    case 'finalCategory':
    case 'finalClue':
    case 'finalAnswer':
      return t('create.unfilled.area.final')
  }
}

export interface AreaCount {
  readonly area: string
  readonly count: number
}

/** The area names in order of first appearance, each with its field count. */
export function groupedByArea(fields: readonly UnfilledField[], t: Translate): AreaCount[] {
  const groups: { area: string; count: number }[] = []
  for (const field of fields) {
    const area = fieldArea(field, t)
    const group = groups.find((existing) => existing.area === area)
    if (group === undefined) groups.push({ area, count: 1 })
    else group.count += 1
  }
  return groups
}
