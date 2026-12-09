import { describe, expect, it } from 'vitest'
import { generateJoinCode, JOIN_CODE_ALPHABET, JOIN_CODE_LENGTH } from './joinCode'

describe('generateJoinCode', () => {
  it('draws each character from the alphabet with the injected random', () => {
    const picks = [0, 1, 2, JOIN_CODE_ALPHABET.length - 1, 3, 4]
    let index = 0
    const code = generateJoinCode(() => picks[index++] ?? 0)
    expect(code).toBe('ABC9DE')
  })

  it('makes six unambiguous characters', () => {
    expect(JOIN_CODE_ALPHABET).not.toMatch(/[ILO01]/)
    const code = generateJoinCode((max) => max - 1)
    expect(code).toHaveLength(JOIN_CODE_LENGTH)
    expect(code).toBe('999999')
  })
})
