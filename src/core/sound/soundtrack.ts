// The music loops the host can choose (port of Macpardy `Soundtrack`, #123). Values are the
// raw values Macpardy stores under `sound.soundtrack`, so they're a contract: don't rename them.

import type { TranslationKey } from '../i18n/translator'

/** A track that ships in `resources/sounds`. */
export type BundledSoundtrack =
  | 'boardRoom'
  | 'thinkingRoom'
  | 'loungeKeys'
  | 'retroArcade'
  | 'countdownPulse'
  | 'suddenDeathFinale'
  | 'lastTally'

/** `custom` is the host's own audio file, kept by main in `<userData>/Music`. */
export type Soundtrack = BundledSoundtrack | 'custom'

export const DEFAULT_SOUNDTRACK: Soundtrack = 'boardRoom'
export const DEFAULT_FINAL_SOUNDTRACK: Soundtrack = 'suddenDeathFinale'

/** The board music choices, in menu order; `custom` is offered only once it's added. */
export const BOARD_SOUNDTRACKS: readonly BundledSoundtrack[] = [
  'boardRoom',
  'thinkingRoom',
  'loungeKeys',
  'retroArcade',
  'countdownPulse',
]

/** The Final Openpardy music choices; `custom` is offered only once it's added. */
export const FINAL_SOUNDTRACKS: readonly BundledSoundtrack[] = ['suddenDeathFinale', 'lastTally']

/** The tracks that ship in `resources/sounds`. */
export const BUNDLED_SOUNDTRACKS: readonly BundledSoundtrack[] = [
  ...BOARD_SOUNDTRACKS,
  ...FINAL_SOUNDTRACKS,
]

/** The file in `resources/sounds` for each bundled track. */
export const SOUNDTRACK_FILES: Readonly<Record<BundledSoundtrack, string>> = {
  boardRoom: 'background_music.wav',
  thinkingRoom: 'music_thinking_room.mp3',
  suddenDeathFinale: 'final_sudden_death_finale.mp3',
  lastTally: 'final_the_last_tally.mp3',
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
  thinkingRoom: {
    title: 'sound.soundtrack.thinking_room',
    caption: 'sound.soundtrack.thinking_room.caption',
  },
  suddenDeathFinale: {
    title: 'sound.soundtrack.sudden_death_finale',
    caption: 'sound.soundtrack.sudden_death_finale.caption',
  },
  lastTally: {
    title: 'sound.soundtrack.last_tally',
    caption: 'sound.soundtrack.last_tally.caption',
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
 * A stored choice from `list`, or `fallback` when it's unknown, from the other list, or the
 * host's own track with no file.
 */
function storedChoice(
  stored: unknown,
  list: readonly BundledSoundtrack[],
  fallback: Soundtrack,
  hasCustomTrack: boolean,
): Soundtrack {
  if (stored === 'custom') return hasCustomTrack ? 'custom' : fallback
  return isSoundtrack(stored) && (list as readonly Soundtrack[]).includes(stored)
    ? stored
    : fallback
}

export function boardSoundtrack(stored: unknown, hasCustomTrack: boolean): Soundtrack {
  return storedChoice(stored, BOARD_SOUNDTRACKS, DEFAULT_SOUNDTRACK, hasCustomTrack)
}

export function finalSoundtrack(stored: unknown, hasCustomTrack: boolean): Soundtrack {
  return storedChoice(stored, FINAL_SOUNDTRACKS, DEFAULT_FINAL_SOUNDTRACK, hasCustomTrack)
}

// Music volume (0…1), as Macpardy's `SoundPlayer.musicVolume`.
export const DEFAULT_MUSIC_VOLUME = 0.25

export function clampMusicVolume(value: number): number {
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : DEFAULT_MUSIC_VOLUME
}
