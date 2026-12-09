import { describe, expect, it } from 'vitest'
import { FINAL_ANSWER_MAX_LENGTH, FinalAnswerBook, normalizeFinalAnswer } from './finalAnswerBook'

const team = 'TEAM-A'
const other = 'TEAM-B'

function openBook(answers: Record<string, string> = {}): FinalAnswerBook {
  const book = new FinalAnswerBook()
  book.set('open', answers)
  return book
}

describe('normalizeFinalAnswer', () => {
  it('trims and folds line breaks into spaces', () => {
    expect(normalizeFinalAnswer('  What is\nParis? ')).toBe('What is Paris?')
    expect(normalizeFinalAnswer('a\r\nb c')).toBe('a b c')
    expect(normalizeFinalAnswer(' \n ')).toBe('')
  })
})

describe('FinalAnswerBook', () => {
  it('rejects answers while closed or locked', () => {
    const book = new FinalAnswerBook()
    expect(book.submit(team, 'Paris')).toEqual({ kind: 'rejected', reason: 'notOpen' })
    book.set('locked', {})
    expect(book.submit(team, 'Paris')).toEqual({ kind: 'rejected', reason: 'notOpen' })
  })

  it('accepts and normalizes an answer', () => {
    const book = openBook()
    expect(book.submit(team, '  What is\nParis?  ')).toEqual({
      kind: 'accepted',
      answer: 'What is Paris?',
    })
    expect(book.info(team)).toEqual({ open: true, answer: 'What is Paris?', maxLength: 200 })
  })

  it('keeps the latest submission while open', () => {
    const book = openBook()
    book.submit(team, 'Paris')
    expect(book.submit(team, 'Lyon')).toEqual({ kind: 'accepted', answer: 'Lyon' })
    expect(book.info(team)?.answer).toBe('Lyon')
  })

  it('rejects empty and too-long answers, counting characters as people see them', () => {
    const book = openBook()
    expect(book.submit(team, ' \n ')).toEqual({ kind: 'rejected', reason: 'empty' })
    const long = 'a'.repeat(FINAL_ANSWER_MAX_LENGTH + 1)
    expect(book.submit(team, long)).toEqual({ kind: 'rejected', reason: 'tooLong' })
    const exact = 'a'.repeat(FINAL_ANSWER_MAX_LENGTH)
    expect(book.submit(team, exact)).toEqual({ kind: 'accepted', answer: exact })
    const emoji = '👍🏽'.repeat(FINAL_ANSWER_MAX_LENGTH)
    expect(book.submit(team, emoji)).toEqual({ kind: 'accepted', answer: emoji })
  })

  it('keeps the previous answer when a submission is rejected', () => {
    const book = openBook({ [team]: 'Paris' })
    expect(book.submit(team, '')).toEqual({ kind: 'rejected', reason: 'empty' })
    expect(book.info(team)?.answer).toBe('Paris')
  })

  it('shows the seeded answers read-only while locked', () => {
    const book = new FinalAnswerBook()
    book.set('locked', { [team]: 'Paris' })
    expect(book.info(team)).toEqual({ open: false, answer: 'Paris', maxLength: 200 })
    expect(book.info(other)).toEqual({ open: false, maxLength: 200 })
  })

  it('forgets the answers and hides the screen when closed', () => {
    const book = openBook({ [team]: 'Paris' })
    book.set('closed', { [team]: 'Paris' })
    expect(book.info(team)).toBeUndefined()
    book.set('open', {})
    expect(book.info(team)?.answer).toBeUndefined()
  })
})
