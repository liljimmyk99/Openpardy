// The editor's working copy of a game (Macpardy `CreateMacpardyGameModels`). Pure data; the
// editor itself arrives in Phase 6.

import type { QuestionImage } from '../model/questionImage'

export interface DraftQuestion {
  readonly value: number
  readonly clue: string
  readonly response: string
  readonly isDailyDouble: boolean
  readonly image?: QuestionImage
}

export interface DraftCategory {
  readonly id: string
  readonly title: string
  readonly questions: readonly DraftQuestion[]
}

export interface DraftFinalOpenpardy {
  readonly category: string
  readonly clue: string
  readonly response: string
}

const isFilled = (text: string): boolean => text.trim() !== ''

export function isDraftQuestionComplete(question: DraftQuestion): boolean {
  return isFilled(question.clue) && isFilled(question.response)
}

export function isDraftFinalComplete(final: DraftFinalOpenpardy): boolean {
  return isFilled(final.category) && isFilled(final.clue) && isFilled(final.response)
}
