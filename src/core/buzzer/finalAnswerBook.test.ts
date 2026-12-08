import { describe, expect, it } from 'vitest'
import { normalizeFinalAnswer } from './finalAnswerBook'

describe('normalizeFinalAnswer', () => {
  it('trims and folds line breaks into spaces', () => {
    expect(normalizeFinalAnswer('  What is\nParis? ')).toBe('What is Paris?')
    expect(normalizeFinalAnswer('a\r\nb\u2028c')).toBe('a b c')
    expect(normalizeFinalAnswer(' \n ')).toBe('')
  })
})
