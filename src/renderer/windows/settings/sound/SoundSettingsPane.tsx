import { useEffect } from 'react'
import { BOARD_SOUNDTRACKS, FINAL_SOUNDTRACKS } from '../../../../core/sound/soundtrack'
import type { SettingsView } from '../../../../shared/ipc'
import buttons from '../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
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
          customTrackName={settings.customTrack?.name}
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

      <h2 className={styles['header']}>{t('control.toolbar.sound.final_soundtrack')}</h2>
      <section className={styles['section']}>
        <SoundtrackList
          tracks={FINAL_SOUNDTRACKS}
          customTrackName={settings.customTrack?.name}
          selected={settings.finalSoundtrack}
          previewing={settings.previewing}
          location="Settings › Sound › Final"
          onPick={(track) => {
            sendSettings({ type: 'setFinalSoundtrack', track })
          }}
        />
        <p className={styles['footer']}>{t('settings.sound.final_soundtrack.footer')}</p>
      </section>

      <h2 className={styles['header']}>{t('settings.sound.your_track')}</h2>
      <section className={styles['section']}>
        {settings.customTrack !== null && (
          <p className={styles['radio']}>{settings.customTrack.name}</p>
        )}
        <div className={styles['row']}>
          <LoggedButton
            location="Settings › Sound › Add audio file"
            className={buttons['button']}
            onClick={() => {
              sendSettings({ type: 'addCustomTrack' })
            }}
          >
            {t('settings.sound.add_track')}
          </LoggedButton>
          {settings.customTrack !== null && (
            <LoggedButton
              location="Settings › Sound › Remove audio file"
              className={`${buttons['button']} ${buttons['destructive']}`}
              onClick={() => {
                sendSettings({ type: 'removeCustomTrack' })
              }}
            >
              {t('settings.sound.remove_track')}
            </LoggedButton>
          )}
        </div>
        <p className={styles['footer']}>{t('settings.sound.your_track.footer')}</p>
      </section>
    </>
  )
}
