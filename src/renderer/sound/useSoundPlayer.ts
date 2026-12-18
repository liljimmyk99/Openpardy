// Mounted once in the Control window: plays main's sound commands and keeps the player in step
// with the stored sound settings (Sound menu and Settings › Sound).
import { useEffect } from 'react'
import { sendSettings, useSettingsView } from '../hooks/useSettings'
import { log } from '../logging/log'
import { SoundPlayer } from './SoundPlayer'
import { SOUND_URLS, SOUNDTRACK_URLS } from './soundUrls'

let shared: SoundPlayer | undefined

function soundPlayer(): SoundPlayer {
  shared ??= new SoundPlayer({
    createAudio: (url) => {
      const audio = new Audio(url)
      audio.preload = 'auto'
      return audio
    },
    effectUrl: (effect) => SOUND_URLS[effect],
    trackUrl: (track) => SOUNDTRACK_URLS[track],
    onPreviewEnded: () => {
      sendSettings({ type: 'stopPreview' })
    },
    log: log.control,
  })
  return shared
}

export function useSoundPlayer(): void {
  const sound = useSettingsView()?.sound
  useEffect(() => {
    if (sound !== undefined) soundPlayer().apply(sound)
  }, [sound])
  useEffect(
    () =>
      window.openpardy.sound.onCommand((command) => {
        soundPlayer().handle(command)
      }),
    [],
  )
}
