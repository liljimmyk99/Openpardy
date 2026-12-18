import { describe, expect, it } from 'vitest'
import { BOARD_SOUNDTRACKS, BUNDLED_SOUNDTRACKS, FINAL_SOUNDTRACKS } from './soundtrack'

describe('Soundtrack', () => {
  it('board and Final lists cover every bundled track once', () => {
    const listed = [...BOARD_SOUNDTRACKS, ...FINAL_SOUNDTRACKS]
    expect(new Set(listed).size).toBe(listed.length)
    expect([...listed].sort()).toEqual([...BUNDLED_SOUNDTRACKS].sort())
  })
})
