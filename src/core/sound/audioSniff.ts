// Tells whether a file is audio the Control window's `<audio>` can play, from its first bytes.
// Macpardy asks `AVAudioPlayer`; Chromium has no such check outside a page, so the host's own
// track is checked here before it's copied in.

/** The extensions the file picker offers (AIFF isn't: Chromium can't play it). */
export const CUSTOM_TRACK_EXTENSIONS = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'flac'] as const

/** How many leading bytes `isPlayableAudio` looks at. */
export const AUDIO_SNIFF_LENGTH = 12

const ascii = (bytes: Uint8Array, offset: number, text: string): boolean =>
  Array.from({ length: text.length }, (_, index) => text.charCodeAt(index)).every(
    (code, index) => bytes[offset + index] === code,
  )

export function isPlayableAudio(bytes: Uint8Array): boolean {
  const first = bytes[0] ?? 0
  const second = bytes[1] ?? 0
  return (
    ascii(bytes, 0, 'ID3') || // MP3 with tags
    (first === 0xff && (second & 0xe0) === 0xe0) || // MP3 frame or ADTS AAC
    (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WAVE')) ||
    ascii(bytes, 4, 'ftyp') || // M4A / MP4
    ascii(bytes, 0, 'OggS') ||
    ascii(bytes, 0, 'fLaC')
  )
}
