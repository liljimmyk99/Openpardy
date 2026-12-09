// Value equality for drafts (Swift's synthesized `Equatable`): decides whether the editor has
// unsaved changes and whether an edit is a change at all.

import type { QuestionImage } from '../model/questionImage'
import type { BoardDraft } from './boardDraft'
import type { DraftCategory, DraftQuestion } from './draftModels'

function bytesEqual(a: Uint8Array | undefined, b: Uint8Array | undefined): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined || a.length !== b.length) return false
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false
  }
  return true
}

export function imagesEqual(a: QuestionImage | undefined, b: QuestionImage | undefined): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined) return false
  return a.path === b.path && bytesEqual(a.data, b.data)
}

function questionsEqual(a: DraftQuestion, b: DraftQuestion): boolean {
  return (
    a === b ||
    (a.value === b.value &&
      a.clue === b.clue &&
      a.response === b.response &&
      a.isDailyDouble === b.isDailyDouble &&
      imagesEqual(a.image, b.image))
  )
}

function listsEqual<T>(a: readonly T[], b: readonly T[], equal: (x: T, y: T) => boolean): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  return a.every((item, index) => {
    const other = b[index]
    return other !== undefined && equal(item, other)
  })
}

function categoriesEqual(a: DraftCategory, b: DraftCategory): boolean {
  return (
    a === b ||
    (a.id === b.id && a.title === b.title && listsEqual(a.questions, b.questions, questionsEqual))
  )
}

export function draftsEqual(a: BoardDraft, b: BoardDraft): boolean {
  if (a === b) return true
  const same = (x: number, y: number) => x === y
  return (
    a.title === b.title &&
    a.round1Title === b.round1Title &&
    a.round2Title === b.round2Title &&
    a.finalTitle === b.finalTitle &&
    listsEqual(a.round1Values, b.round1Values, same) &&
    listsEqual(a.round2Values, b.round2Values, same) &&
    listsEqual(a.round1Categories, b.round1Categories, categoriesEqual) &&
    listsEqual(a.round2Categories, b.round2Categories, categoriesEqual) &&
    a.finalOpenpardy.category === b.finalOpenpardy.category &&
    a.finalOpenpardy.clue === b.finalOpenpardy.clue &&
    a.finalOpenpardy.response === b.finalOpenpardy.response
  )
}
