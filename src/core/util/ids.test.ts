import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'

describe('sequentialIds', () => {
  it('counts up in uppercase UUID form', () => {
    const newId = sequentialIds()
    expect(newId()).toBe('00000000-0000-4000-8000-000000000001')
    expect(newId()).toBe('00000000-0000-4000-8000-000000000002')
  })

  it('keeps separate generators apart by prefix', () => {
    expect(sequentialIds('AAAAAAAA')()).toBe('AAAAAAAA-0000-4000-8000-000000000001')
  })
})
