import { describe, expect, it } from 'vitest'
import { createTranslator, t } from './t'

describe('createTranslator', () => {
  const translate = createTranslator<Record<string, string>>({
    greeting: 'Hello',
    score: '{0} has {1} points',
    repeated: '{0} and {0}',
  })

  it('returns the string for a key', () => {
    expect(translate('greeting')).toBe('Hello')
  })

  it('fills numbered placeholders', () => {
    expect(translate('score', ['Team 1', 400])).toBe('Team 1 has 400 points')
  })

  it('fills a placeholder used twice', () => {
    expect(translate('repeated', ['A'])).toBe('A and A')
  })

  it('leaves placeholders without an argument', () => {
    expect(translate('score', ['Team 1'])).toBe('Team 1 has {1} points')
  })

  it('returns the key when it is missing', () => {
    expect(translate('missing.key')).toBe('missing.key')
  })
})

describe('t', () => {
  it('reads locales/en.json', () => {
    expect(t('app.name')).toBe('Openpardy')
  })
})
