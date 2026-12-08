// Final answers typed on phones (BuzzerCore `FinalAnswerBook`). Only what the game rules need
// so far; the book itself arrives with the buzzer port in Phase 5.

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
