// Final answers typed on phones (BuzzerCore `FinalAnswerBook`).

import { graphemeLength } from '../text/graphemes'

/** Whether phones can type a Final answer. */
export type FinalAnswerWindow =
  /** Not in the Final clue or answer: phones show the buzzer. */
  | 'closed'
  /** The Final clue is up: phones can submit and change their answer. */
  | 'open'
  /** Time ran out or the correct response is revealed: answers are read-only. */
  | 'locked'

/** Longest answer kept, in characters. */
export const FINAL_ANSWER_MAX_LENGTH = 200

/**
 * Trims surrounding whitespace and folds line breaks into spaces, so an answer always fits on
 * one line on the host's screen.
 */
export function normalizeFinalAnswer(answer: string): string {
  return answer
    .split(/\r\n|[\n\r\v\f\u0085\u2028\u2029]/)
    .join(' ')
    .trim()
}

/** What a phone shows on its answer screen. */
export interface AnswerInfo {
  /** True while the team can still submit or change its answer. */
  readonly open: boolean
  /** The team's saved answer, if it sent one. */
  readonly answer?: string
  /** Longest answer accepted, in characters. */
  readonly maxLength: number
}

export interface AnswerSubmission {
  readonly teamId: string
  readonly answer: string
}

export type AnswerRejectReason = 'notOpen' | 'empty' | 'tooLong'

export type AnswerSubmitResult =
  | { readonly kind: 'accepted'; readonly answer: string }
  | { readonly kind: 'rejected'; readonly reason: AnswerRejectReason }

export class FinalAnswerBook {
  #window: FinalAnswerWindow = 'closed'
  #answers = new Map<string, string>()

  get window(): FinalAnswerWindow {
    return this.#window
  }

  /** Opens, locks or closes answering, taking the answers stored in the game. */
  set(window: FinalAnswerWindow, answers: Readonly<Record<string, string>>): void {
    this.#window = window
    this.#answers = new Map(window === 'closed' ? [] : Object.entries(answers))
  }

  /**
   * Saves a team's answer. While answering is open the latest submission wins, so a team can
   * change its mind until the host reveals the response.
   */
  submit(teamId: string, answer: string): AnswerSubmitResult {
    if (this.#window !== 'open') return { kind: 'rejected', reason: 'notOpen' }
    const cleaned = normalizeFinalAnswer(answer)
    if (cleaned === '') return { kind: 'rejected', reason: 'empty' }
    if (graphemeLength(cleaned) > FINAL_ANSWER_MAX_LENGTH) {
      return { kind: 'rejected', reason: 'tooLong' }
    }
    this.#answers.set(teamId, cleaned)
    return { kind: 'accepted', answer: cleaned }
  }

  /** Undefined while answering is closed (the phone shows its buzzer). */
  info(teamId: string): AnswerInfo | undefined {
    if (this.#window === 'closed') return undefined
    const answer = this.#answers.get(teamId)
    return {
      open: this.#window === 'open',
      ...(answer === undefined ? {} : { answer }),
      maxLength: FINAL_ANSWER_MAX_LENGTH,
    }
  }
}
