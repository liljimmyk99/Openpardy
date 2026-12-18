import { useId } from 'react'
import { sendSettings } from '../../../hooks/useSettings'
import { t } from '../../../i18n/t'
import styles from './sound.module.css'

/**
 * The music volume (Macpardy's Music Volume slider). The music follows the slider as it moves;
 * main stores and logs the value once it's released.
 */
export function MusicVolumeSlider({
  volume,
  disabled = false,
}: {
  readonly volume: number
  readonly disabled?: boolean
}) {
  const id = useId()
  const percent = Math.round(volume * 100)
  const send = (value: string, done: boolean) => {
    sendSettings({ type: 'setMusicVolume', volume: Number(value) / 100, done })
  }
  return (
    <div className={styles['volume']} data-disabled={disabled}>
      <label htmlFor={id} className={styles['volumeLabel']}>
        {t('settings.sound.music_volume')}
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        value={percent}
        disabled={disabled}
        className={styles['slider']}
        onChange={(event) => {
          send(event.currentTarget.value, false)
        }}
        onPointerUp={(event) => {
          send(event.currentTarget.value, true)
        }}
        onKeyUp={(event) => {
          send(event.currentTarget.value, true)
        }}
      />
      <span className={styles['percent']}>{t('settings.sound.volume_percent', [percent])}</span>
    </div>
  )
}
