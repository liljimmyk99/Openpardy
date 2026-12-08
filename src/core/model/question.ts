import type { QuestionImage } from './questionImage'

export interface Question {
  readonly id: string
  readonly value: number
  readonly clue: string
  readonly response: string
  readonly hasBeenPlayed: boolean
  readonly isDailyDouble: boolean
  readonly image?: QuestionImage
}

export interface QuestionInit {
  readonly id: string
  readonly value: number
  readonly clue: string
  readonly response: string
  readonly hasBeenPlayed?: boolean
  readonly isDailyDouble?: boolean
  readonly image?: QuestionImage | undefined
}

export function makeQuestion(init: QuestionInit): Question {
  return {
    id: init.id,
    value: init.value,
    clue: init.clue,
    response: init.response,
    hasBeenPlayed: init.hasBeenPlayed ?? false,
    isDailyDouble: init.isDailyDouble ?? false,
    ...(init.image === undefined ? {} : { image: init.image }),
  }
}

/**
 * "$400 DD #1A2B3C4D". The value and id only: without its board a clue has no location, and
 * its text is never logged. The game store adds the round and category.
 */
export function describeQuestion(question: Question): string {
  return `$${question.value}${question.isDailyDouble ? ' DD' : ''} #${question.id.slice(0, 8)}`
}
