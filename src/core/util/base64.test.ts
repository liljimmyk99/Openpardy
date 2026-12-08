import { describe, expect, it } from 'vitest'
import { decodeBase64, encodeBase64 } from './base64'

const bytes = (...values: number[]): Uint8Array => new Uint8Array(values)

describe('base64', () => {
  it('encodes with padding like Swift', () => {
    expect(encodeBase64(bytes())).toBe('')
    expect(encodeBase64(bytes(0x66))).toBe('Zg==')
    expect(encodeBase64(bytes(0x66, 0x6f))).toBe('Zm8=')
    expect(encodeBase64(bytes(0x66, 0x6f, 0x6f))).toBe('Zm9v')
    expect(encodeBase64(bytes(0xff, 0xfe, 0xfd, 0x00))).toBe('//79AA==')
  })

  it('round-trips every byte value', () => {
    const all = new Uint8Array(256).map((_, index) => index)
    expect(decodeBase64(encodeBase64(all))).toEqual(all)
  })

  it('rejects text that is not base64', () => {
    expect(decodeBase64('Zm9v!')).toBeUndefined()
    expect(decodeBase64('Z')).toBeUndefined()
  })

  it('accepts missing padding', () => {
    expect(decodeBase64('Zg')).toEqual(bytes(0x66))
  })
})
