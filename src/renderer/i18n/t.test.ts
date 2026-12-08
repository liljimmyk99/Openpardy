import { describe, expect, it } from 'vitest'
import { t } from './t'

describe('t', () => {
  it('reads locales/en.json', () => {
    expect(t('app.name')).toBe('Openpardy')
  })

  it('fills placeholders', () => {
    expect(t('team.default_name', [2])).toBe('Team 2')
  })
})
