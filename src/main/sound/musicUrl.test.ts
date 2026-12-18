import { describe, expect, it } from 'vitest'
import { customTrackUrl, musicFileFor } from './musicUrl'

describe('musicFileFor', () => {
  it('serves the kept track for a custom-track address only', () => {
    expect(musicFileFor(customTrackUrl(3), '/data/Music/song.mp3')).toBe('/data/Music/song.mp3')
    expect(musicFileFor(customTrackUrl(3), undefined)).toBeUndefined()
    expect(musicFileFor('openpardy-music://other/../../etc/passwd', '/x.mp3')).toBeUndefined()
    expect(musicFileFor('file:///etc/passwd', '/x.mp3')).toBeUndefined()
    expect(musicFileFor('not a url', '/x.mp3')).toBeUndefined()
  })
})
