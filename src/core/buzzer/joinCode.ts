// The 6-character Game PIN (BuzzerCore `JoinCodeGenerator`).

import type { RandomInt } from '../util/random'

/** Uppercase letters and digits that can't be mistaken for each other (no I, L, O, 0, 1). */
export const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const JOIN_CODE_LENGTH = 6

/** A new join code. Main passes `crypto.randomInt`, so codes can't be predicted. */
export function generateJoinCode(randomInt: RandomInt): string {
  let code = ''
  for (let index = 0; index < JOIN_CODE_LENGTH; index++) {
    code += JOIN_CODE_ALPHABET.charAt(randomInt(JOIN_CODE_ALPHABET.length))
  }
  return code
}
