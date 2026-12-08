import { describe, expect, it } from 'vitest'
import { toSwiftJson } from './swiftJson'

describe('toSwiftJson', () => {
  it('writes sorted keys with Swift spacing', () => {
    expect(toSwiftJson({ b: 1, a: [true, null, 'x'] })).toBe(
      '{\n  "a" : [\n    true,\n    null,\n    "x"\n  ],\n  "b" : 1\n}',
    )
  })

  it('escapes slashes, quotes and control characters like Swift', () => {
    expect(toSwiftJson('images/a.png "q" \\ \n\t\u0001')).toBe(
      '"images\\/a.png \\"q\\" \\\\ \\n\\t\\u0001"',
    )
  })

  it('keeps non-ASCII text as is', () => {
    expect(toSwiftJson('Señor – ü')).toBe('"Señor – ü"')
  })

  it('leaves out undefined members', () => {
    expect(toSwiftJson({ a: undefined, b: 'x' })).toBe('{\n  "b" : "x"\n}')
  })
})
