// Port of BuzzerCore WebSocketCloseCodeTests. Reading the code from a close frame's payload
// isn't ported: `ws` parses close frames.
import { describe, expect, it } from 'vitest'
import { describeCloseCode } from './closeCode'

describe('describeCloseCode', () => {
  it('describes close codes', () => {
    expect(describeCloseCode(undefined)).toBe('no status code')
    expect(describeCloseCode(1001)).toBe('1001 going away: tab closed, reloaded or navigated away')
    expect(describeCloseCode(4321)).toBe('code 4321')
  })
})
