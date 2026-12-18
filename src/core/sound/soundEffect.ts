/** A sound effect the app plays once (music is a `Soundtrack`). Values are the file names in `resources/sounds` (`.wav`). */
export type SoundEffect = 'incorrect' | 'timer_warning' | 'daily_double' | 'final_openpardy'

export const ALL_SOUND_EFFECTS: readonly SoundEffect[] = [
  'incorrect',
  'timer_warning',
  'daily_double',
  'final_openpardy',
]

export const SOUND_FILE_EXTENSION = 'wav'

/** Where sound commands go. Main forwards them to the Control window, which plays them. */
export interface SoundSink {
  /** Plays `effect` once, starting `fromSeconds` into the file. */
  play(effect: SoundEffect, fromSeconds?: number): void
  stop(effect: SoundEffect): void
}

export const silentSound: SoundSink = {
  play: () => undefined,
  stop: () => undefined,
}
