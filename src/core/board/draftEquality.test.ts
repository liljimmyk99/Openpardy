import { describe, expect, it } from 'vitest'
import { testTranslate as t } from '../game/testing'
import { makeDraft } from '../model/boardDefaults'
import { sequentialIds } from '../util/ids'
import { draftsEqual, imagesEqual } from './draftEquality'

describe('draftsEqual', () => {
  it('compares by value', () => {
    const a = makeDraft({ t, newId: sequentialIds() })
    const b = makeDraft({ t, newId: sequentialIds() })
    expect(draftsEqual(a, b)).toBe(true)
    expect(draftsEqual(a, { ...b, title: 'Other' })).toBe(false)
    expect(draftsEqual(a, { ...b, finalTitle: 'Other' })).toBe(false)
    expect(draftsEqual(a, makeDraft({ t, newId: sequentialIds('22222222') }))).toBe(false)
  })

  it('compares image bytes', () => {
    const data = new Uint8Array([1, 2, 3])
    expect(imagesEqual({ path: 'a', data }, { path: 'a', data: new Uint8Array([1, 2, 3]) })).toBe(
      true,
    )
    expect(imagesEqual({ path: 'a', data }, { path: 'a', data: new Uint8Array([1, 2]) })).toBe(
      false,
    )
    expect(imagesEqual({ path: 'a' }, { path: 'b' })).toBe(false)
    expect(imagesEqual(undefined, { path: 'a' })).toBe(false)
  })
})
