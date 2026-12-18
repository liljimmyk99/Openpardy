import { describe, expect, it } from 'vitest'
import { isPlayableAudio } from './audioSniff'

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === 'string' ? Array.from(new TextEncoder().encode(part)) : part,
    ),
  )

describe('isPlayableAudio', () => {
  it('knows MP3, WAV, M4A, Ogg and FLAC', () => {
    expect(isPlayableAudio(bytes('ID3', [4, 0]))).toBe(true)
    expect(isPlayableAudio(bytes([0xff, 0xfb, 0x90]))).toBe(true)
    expect(isPlayableAudio(bytes('RIFF', [0, 0, 0, 0], 'WAVE'))).toBe(true)
    expect(isPlayableAudio(bytes([0, 0, 0, 32], 'ftypM4A '))).toBe(true)
    expect(isPlayableAudio(bytes('OggS'))).toBe(true)
    expect(isPlayableAudio(bytes('fLaC'))).toBe(true)
  })

  it('refuses everything else', () => {
    expect(isPlayableAudio(bytes('%PDF-1.7'))).toBe(false)
    expect(isPlayableAudio(bytes('RIFF', [0, 0, 0, 0], 'AVI '))).toBe(false)
    expect(isPlayableAudio(bytes('FORM', [0, 0, 0, 0], 'AIFF'))).toBe(false)
    expect(isPlayableAudio(bytes())).toBe(false)
  })
})
