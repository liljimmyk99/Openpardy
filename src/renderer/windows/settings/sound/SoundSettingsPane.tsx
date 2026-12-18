import { useEffect } from 'react'
import { BOARD_SOUNDTRACKS } from '../../../../core/sound/soundtrack'
import type { SettingsView } from '../../../../shared/ipc'
import { MusicVolumeSlider } from '../../../components/shared/sound/MusicVolumeSlider'
import { SoundtrackList } from '../../../components/shared/sound/SoundtrackRow'
import { sendSettings } from '../../../hooks/useSettings'
import { t } from '../../../i18n/t'
import { SettingToggle } from '../SettingToggle'
import styles from '../SettingsWindow.module.css'

/**
 * The Sound pane (Macpardy `SoundSettingsPane`): the toolbar Sound menu's switches, the
 * soundtrack with previews and the music volume. Both read and write the same settings, so
 * they stay in step. Leaving the pane stops a preview (main also stops it when the window
 * closes).
 */
export function SoundSettingsPane({ settings }: { readonly settings: SettingsView['sound'] }) {
  useEffect(
    () => () => {
      sendSettings({ type: 'stopPreview' })
    },
    [],
  )
  return (
    <>
      <section className={styles['section']}>
        <SettingToggle
          label={t('control.toolbar.sound.effects')}
          checked={settings.effectsEnabled}
          location="Settings › Sound › Sound Effects"
          onChange={(enabled) => {
            sendSettings({ type: 'setSoundEffectsEnabled', enabled })
          }}
        />
        <SettingToggle
          label={t('control.toolbar.sound.music')}
          checked={settings.musicEnabled}
          location="Settings › Sound › Background Music"
          onChange={(enabled) => {
            sendSettings({ type: 'setMusicEnabled', enabled })
          }}
        />
      </section>

      <h2 className={styles['header']}>{t('control.toolbar.sound.soundtrack')}</h2>
      <section className={styles['section']}>
        <SoundtrackList
          tracks={BOARD_SOUNDTRACKS}
          selected={settings.soundtrack}
          previewing={settings.previewing}
          location="Settings › Sound"
          onPick={(track) => {
            sendSettings({ type: 'setSoundtrack', track })
          }}
        />
        <MusicVolumeSlider volume={settings.musicVolume} />
        <p className={styles['footer']}>{t('settings.sound.soundtrack_footer')}</p>
      </section>
    </>
  )
}
