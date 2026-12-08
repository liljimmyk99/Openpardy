/** A sound the app can play. Values are the file names in `resources/sounds` (`.wav`). */
export type SoundEffect =
  'incorrect' | 'timer_warning' | 'daily_double' | 'final_openpardy' | 'background_music'

export const ALL_SOUND_EFFECTS: readonly SoundEffect[] = [
  'incorrect',
  'timer_warning',
  'daily_double',
  'final_openpardy',
  'background_music',
]

export const SOUND_FILE_EXTENSION = 'wav'

/** Music is controlled separately from the effects, loops, and plays quieter. */
export function isMusic(effect: SoundEffect): boolean {
  return effect === 'background_music'
}

export function soundVolume(effect: SoundEffect): number {
  return isMusic(effect) ? 0.25 : 1
}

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
