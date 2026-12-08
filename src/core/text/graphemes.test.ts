import { describe, expect, it } from 'vitest'
import { graphemeLength, prefixGraphemes } from './graphemes'

describe('graphemes', () => {
  it('counts user-perceived characters', () => {
    expect(graphemeLength('')).toBe(0)
    expect(graphemeLength('What is the Nile?')).toBe(17)
    expect(graphemeLength('👍🏽é')).toBe(2)
    expect(graphemeLength('é')).toBe(1)
  })

  it('takes a prefix without splitting a character', () => {
    expect(prefixGraphemes('👍🏽👍🏽👍🏽', 2)).toBe('👍🏽👍🏽')
    expect(prefixGraphemes('abc', 10)).toBe('abc')
    expect(prefixGraphemes('abc', 0)).toBe('')
  })
})
