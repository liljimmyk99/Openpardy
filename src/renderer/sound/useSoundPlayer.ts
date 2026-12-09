// Mounted once in the Control window: plays main's sound commands and keeps the player's
// switches in step with the stored settings (Sound menu and Settings › Sound).
import { useEffect } from 'react'
import { useSettingsView } from '../hooks/useSettings'
import { log } from '../logging/log'
import { SoundPlayer } from './SoundPlayer'
import { SOUND_URLS } from './soundUrls'

let shared: SoundPlayer | undefined

function soundPlayer(): SoundPlayer {
  shared ??= new SoundPlayer({
    createAudio: (effect) => {
      const audio = new Audio(SOUND_URLS[effect])
      audio.preload = 'auto'
      return audio
    },
    log: log.control,
  })
  return shared
}

export function useSoundPlayer(): void {
  const sound = useSettingsView()?.sound
  useEffect(() => {
    if (sound !== undefined) soundPlayer().setSwitches(sound)
  }, [sound])
  useEffect(
    () =>
      window.openpardy.sound.onCommand((command) => {
        soundPlayer().handle(command)
      }),
    [],
  )
}
