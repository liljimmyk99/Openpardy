import { describe, expect, it } from 'vitest'
import { convertCatalog, convertKey, convertValue, mergeCatalogs } from './import-xcstrings'

const unit = (value: string) => ({ localizations: { en: { stringUnit: { value } } } })

describe('import-xcstrings', () => {
  it('strips the Swift format suffix and renames macpardy keys', () => {
    expect(convertKey('launch.resume.detail %@ %lld %lld %lld')).toBe('launch.resume.detail')
    expect(convertKey('round.final_macpardy')).toBe('round.final_openpardy')
  })

  it('turns positional and sequential specifiers into {n}', () => {
    expect(convertValue('%1$@ · Round %2$lld of %3$lld')).toBe('{0} · Round {1} of {2}')
    expect(convertValue('%2$lld then %1$@')).toBe('{1} then {0}')
    expect(convertValue('Max %lld for %@')).toBe('Max {0} for {1}')
    expect(convertValue('100%%')).toBe('100%')
  })

  it('rebrands values, keeping case', () => {
    expect(convertValue('MACPARDY!')).toBe('OPENPARDY!')
    expect(convertValue('Final Macpardy')).toBe('Final Openpardy')
  })

  it('converts plurals, maps listed literals and skips the rest', () => {
    const out = convertCatalog({
      strings: {
        'a.count %lld': {
          localizations: {
            en: {
              variations: {
                plural: {
                  one: { stringUnit: { value: '%lld field' } },
                  other: { stringUnit: { value: '%lld fields' } },
                },
              },
            },
          },
        },
        Scores: {},
        'Some literal': {},
        'b.title': unit('Title'),
      },
    })
    expect(out).toEqual({
      'a.count.one': '{0} field',
      'a.count.other': '{0} fields',
      'control.score.group_title': 'Scores',
      'b.title': 'Title',
    })
  })

  it('keeps existing entries and sorts keys', () => {
    const merged = mergeCatalogs({ 'b.x': 'kept' }, { 'b.x': 'imported', 'a.y': 'new' })
    expect(Object.entries(merged)).toEqual([
      ['a.y', 'new'],
      ['b.x', 'kept'],
    ])
  })
})
