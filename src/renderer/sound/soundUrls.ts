// The sound files, bundled by Vite from resources/sounds so they load from the app's own pages.
import type { SoundEffect } from '../../core/sound/soundEffect'
import backgroundMusic from '../../../resources/sounds/background_music.wav?url'
import dailyDouble from '../../../resources/sounds/daily_double.wav?url'
import finalOpenpardy from '../../../resources/sounds/final_openpardy.wav?url'
import incorrect from '../../../resources/sounds/incorrect.wav?url'
import timerWarning from '../../../resources/sounds/timer_warning.wav?url'

export const SOUND_URLS: Readonly<Record<SoundEffect, string>> = {
  incorrect,
  timer_warning: timerWarning,
  daily_double: dailyDouble,
  final_openpardy: finalOpenpardy,
  background_music: backgroundMusic,
}
