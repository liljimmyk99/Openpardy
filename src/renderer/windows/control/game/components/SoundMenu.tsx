import { useEffect, useRef, useState } from 'react'
import {
  BOARD_SOUNDTRACKS,
  FINAL_SOUNDTRACKS,
  SOUNDTRACK_STRINGS,
} from '../../../../../core/sound/soundtrack'
import buttons from '../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../components/shared/logging/LoggedButton'
import { MusicVolumeSlider } from '../../../../components/shared/sound/MusicVolumeSlider'
import { SoundtrackList } from '../../../../components/shared/sound/SoundtrackRow'
import { openSettings, sendSettings, useSettingsView } from '../../../../hooks/useSettings'
import { t } from '../../../../i18n/t'
import { useLog } from '../../../../logging/LogContext'
import { useLogPresentation } from '../../../../logging/hooks'
import styles from './SoundMenu.module.css'

/**
 * The toolbar's Sound menu (Macpardy `SoundMenu`, drawn as the soundtrack picker design): the
 * Background Music and Sound Effects switches, the board and Final Openpardy soundtracks with
 * previews, the music volume,
 * Add Your Own… (the host's audio file) and a way to Settings › Sound. It edits the same
 * settings as Settings › Sound, so the two stay in step. A preview started here stops when the
 * menu closes.
 */
export function SoundMenu() {
  const sound = useSettingsView()?.sound
  const [isOpen, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const logger = useLog()
  useLogPresentation("menu 'Sound'", isOpen)

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
      sendSettings({ type: 'stopPreview' })
    }
  }, [isOpen])

  if (sound === undefined) return null
  const location = 'Control › Toolbar › Sound'
  const toggle = (label: string, checked: boolean, change: (enabled: boolean) => void) => (
    <input
      type="checkbox"
      role="switch"
      aria-label={label}
      className={styles['switch']}
      checked={checked}
      onChange={(event) => {
        logger.tap(`${location} › ${label}`)
        change(event.currentTarget.checked)
      }}
    />
  )
  const trackName =
    sound.soundtrack === 'custom' && sound.customTrack !== null
      ? sound.customTrack.name
      : t(SOUNDTRACK_STRINGS[sound.soundtrack].title)
  return (
    <div className={styles['anchor']} ref={anchor}>
      <LoggedButton
        location={location}
        className={buttons['button']}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title={t('control.toolbar.sound.help')}
        onClick={() => {
          setOpen(!isOpen)
        }}
      >
        <span aria-hidden="true">{sound.musicEnabled ? '🎵' : '🔇'}</span>
        {t('control.toolbar.sound.music_button', [
          sound.musicEnabled ? trackName : t('control.toolbar.sound.music_off'),
        ])}
      </LoggedButton>
      {isOpen && (
        <div className={styles['menu']} role="dialog" aria-label={t('control.toolbar.sound')}>
          <div className={styles['header']}>
            <div className={styles['heading']}>
              <span className={styles['headingTitle']}>{t('control.toolbar.sound.music')}</span>
              <span className={styles['headingCaption']}>
                {t('control.toolbar.sound.music_footer')}
              </span>
            </div>
            {toggle(t('control.toolbar.sound.music'), sound.musicEnabled, (enabled) => {
              sendSettings({ type: 'setMusicEnabled', enabled })
            })}
          </div>
          <SoundtrackList
            tracks={BOARD_SOUNDTRACKS}
            customTrackName={sound.customTrack?.name}
            selected={sound.soundtrack}
            previewing={sound.previewing}
            location={location}
            disabled={!sound.musicEnabled}
            onPick={(track) => {
              sendSettings({ type: 'setSoundtrack', track })
              if (!sound.musicEnabled) sendSettings({ type: 'setMusicEnabled', enabled: true })
            }}
          />
          <h3 className={`${styles['divided']} ${styles['subheading']}`}>
            {t('control.toolbar.sound.final_soundtrack')}
          </h3>
          <SoundtrackList
            tracks={FINAL_SOUNDTRACKS}
            customTrackName={sound.customTrack?.name}
            selected={sound.finalSoundtrack}
            previewing={sound.previewing}
            location={`${location} › Final`}
            disabled={!sound.musicEnabled}
            onPick={(track) => {
              sendSettings({ type: 'setFinalSoundtrack', track })
              if (!sound.musicEnabled) sendSettings({ type: 'setMusicEnabled', enabled: true })
            }}
          />
          <div className={styles['divided']}>
            <MusicVolumeSlider volume={sound.musicVolume} disabled={!sound.musicEnabled} />
          </div>
          <div className={styles['footer']}>
            <LoggedButton
              location={`${location} › Add Your Own`}
              className={styles['add']}
              onClick={() => {
                sendSettings({ type: 'addCustomTrack' })
              }}
            >
              <span aria-hidden="true" className={styles['plus']}>
                +
              </span>
              {t('control.toolbar.sound.add_own')}
            </LoggedButton>
            <span className={styles['spacer']} />
            <LoggedButton
              location={`${location} › Sound Settings`}
              className={styles['link']}
              onClick={() => {
                setOpen(false)
                openSettings()
              }}
            >
              {t('control.toolbar.sound.open_settings')}
            </LoggedButton>
          </div>
          <div className={styles['footer']}>
            <label className={styles['effects']}>
              {toggle(t('control.toolbar.sound.effects'), sound.effectsEnabled, (enabled) => {
                sendSettings({ type: 'setSoundEffectsEnabled', enabled })
              })}
              {t('control.toolbar.sound.effects')}
            </label>
          </div>
        </div>
      )}
    </div>
  )
}
