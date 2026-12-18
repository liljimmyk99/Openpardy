// The sound files, bundled by Vite from resources/sounds so they load from the app's own pages.
import type { SoundEffect } from '../../core/sound/soundEffect'
import type { BundledSoundtrack } from '../../core/sound/soundtrack'
import boardRoom from '../../../resources/sounds/background_music.wav?url'
import dailyDouble from '../../../resources/sounds/daily_double.wav?url'
import finalOpenpardy from '../../../resources/sounds/final_openpardy.wav?url'
import suddenDeathFinale from '../../../resources/sounds/final_sudden_death_finale.mp3?url'
import lastTally from '../../../resources/sounds/final_the_last_tally.mp3?url'
import incorrect from '../../../resources/sounds/incorrect.wav?url'
import countdownPulse from '../../../resources/sounds/music_countdown_pulse.wav?url'
import loungeKeys from '../../../resources/sounds/music_lounge_keys.wav?url'
import retroArcade from '../../../resources/sounds/music_retro_arcade.wav?url'
import thinkingRoom from '../../../resources/sounds/music_thinking_room.mp3?url'
import timerWarning from '../../../resources/sounds/timer_warning.wav?url'

export const SOUND_URLS: Readonly<Record<SoundEffect, string>> = {
  incorrect,
  timer_warning: timerWarning,
  daily_double: dailyDouble,
  final_openpardy: finalOpenpardy,
}

export const SOUNDTRACK_URLS: Readonly<Record<BundledSoundtrack, string>> = {
  boardRoom,
  thinkingRoom,
  loungeKeys,
  retroArcade,
  countdownPulse,
  suddenDeathFinale,
  lastTally,
}
