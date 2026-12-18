// The music loops the host can choose (port of Macpardy `Soundtrack`, #123). Values are the
// raw values Macpardy stores under `sound.soundtrack`, so they're a contract: don't rename them.

import type { TranslationKey } from '../i18n/translator'

/** A track that ships in `resources/sounds`. */
export type BundledSoundtrack = 'boardRoom' | 'loungeKeys' | 'retroArcade' | 'countdownPulse'

/** `custom` is the host's own audio file, kept by main in `<userData>/Music`. */
export type Soundtrack = BundledSoundtrack | 'custom'

export const DEFAULT_SOUNDTRACK: Soundtrack = 'boardRoom'

/** The board music choices, in menu order; `custom` is offered only once it's added. */
export const BOARD_SOUNDTRACKS: readonly BundledSoundtrack[] = [
  'boardRoom',
  'loungeKeys',
  'retroArcade',
  'countdownPulse',
]

/** The tracks that ship in `resources/sounds`. */
export const BUNDLED_SOUNDTRACKS: readonly BundledSoundtrack[] = BOARD_SOUNDTRACKS

/** The file in `resources/sounds` for each bundled track. */
export const SOUNDTRACK_FILES: Readonly<Record<BundledSoundtrack, string>> = {
  boardRoom: 'background_music.wav',
  loungeKeys: 'music_lounge_keys.wav',
  retroArcade: 'music_retro_arcade.wav',
  countdownPulse: 'music_countdown_pulse.wav',
}

/** Each track's title and caption. */
export const SOUNDTRACK_STRINGS: Readonly<
  Record<Soundtrack, { readonly title: TranslationKey; readonly caption: TranslationKey }>
> = {
  boardRoom: {
    title: 'sound.soundtrack.board_room',
    caption: 'sound.soundtrack.board_room.caption',
  },
  loungeKeys: {
    title: 'sound.soundtrack.lounge_keys',
    caption: 'sound.soundtrack.lounge_keys.caption',
  },
  retroArcade: {
    title: 'sound.soundtrack.retro_arcade',
    caption: 'sound.soundtrack.retro_arcade.caption',
  },
  countdownPulse: {
    title: 'sound.soundtrack.countdown_pulse',
    caption: 'sound.soundtrack.countdown_pulse.caption',
  },
  custom: {
    title: 'sound.soundtrack.custom',
    caption: 'sound.soundtrack.custom.caption',
  },
}

export function isSoundtrack(value: unknown): value is Soundtrack {
  return (
    value === 'custom' ||
    (typeof value === 'string' && (BUNDLED_SOUNDTRACKS as readonly string[]).includes(value))
  )
}

/**
 * The stored board choice, or the default when it's unknown, not a board track, or the host's
 * own track with no file.
 */
export function boardSoundtrack(stored: unknown, hasCustomTrack: boolean): Soundtrack {
  if (stored === 'custom') return hasCustomTrack ? 'custom' : DEFAULT_SOUNDTRACK
  return isSoundtrack(stored) && (BOARD_SOUNDTRACKS as readonly Soundtrack[]).includes(stored)
    ? stored
    : DEFAULT_SOUNDTRACK
}

// Music volume (0…1), as Macpardy's `SoundPlayer.musicVolume`.
export const DEFAULT_MUSIC_VOLUME = 0.25

export function clampMusicVolume(value: number): number {
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : DEFAULT_MUSIC_VOLUME
}
