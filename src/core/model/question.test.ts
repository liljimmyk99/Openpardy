import { describe, expect, it } from 'vitest'
import { describeCategory } from './category'
import { describeQuestion, makeQuestion } from './question'

describe('question descriptions', () => {
  it('never include the clue or response', () => {
    const question = makeQuestion({
      id: '1A2B3C4D-0000-4000-8000-000000000000',
      value: 400,
      clue: 'This river is the longest',
      response: 'What is the Nile?',
      isDailyDouble: true,
    })
    const text = describeQuestion(question)
    expect(text).toBe('$400 DD #1A2B3C4D')
    expect(text).not.toContain('river')
    expect(text).not.toContain('Nile')
  })

  it('describes a category by title and size', () => {
    expect(describeCategory({ id: 'C', title: 'Rivers', questions: [] })).toBe("'Rivers' (0 clues)")
  })
})
