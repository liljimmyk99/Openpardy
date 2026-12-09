import type { SettingsView } from '../../../../shared/ipc'
import { sendSettings } from '../../../hooks/useSettings'
import { t } from '../../../i18n/t'
import { SettingToggle } from '../SettingToggle'
import styles from '../SettingsWindow.module.css'

/**
 * The Sound pane (Macpardy `SoundSettingsPane`): the same two switches as the toolbar's Sound
 * menu. Both read and write the same settings, so they stay in step.
 */
export function SoundSettingsPane({ settings }: { readonly settings: SettingsView['sound'] }) {
  return (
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
  )
}
