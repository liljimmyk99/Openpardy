import { useEffect, useRef, useState } from 'react'
import buttons from '../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../components/shared/logging/LoggedButton'
import { sendSettings, useSettingsView } from '../../../../hooks/useSettings'
import { t } from '../../../../i18n/t'
import { useLog } from '../../../../logging/LogContext'
import { useLogPresentation } from '../../../../logging/hooks'
import styles from './SoundMenu.module.css'

/**
 * The toolbar's Sound menu (Macpardy `SoundMenu`): the Sound Effects and Background Music
 * switches. They are the same settings as Settings › Sound, so the two stay in step.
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
    }
  }, [isOpen])

  if (sound === undefined) return null
  const anyOn = sound.effectsEnabled || sound.musicEnabled
  const item = (label: string, checked: boolean, toggle: (enabled: boolean) => void) => (
    <label className={styles['item']}>
      <input
        type="checkbox"
        role="menuitemcheckbox"
        checked={checked}
        onChange={(event) => {
          logger.tap(`Control › Toolbar › Sound › ${label}`)
          toggle(event.currentTarget.checked)
        }}
      />
      {label}
    </label>
  )
  return (
    <div className={styles['anchor']} ref={anchor}>
      <LoggedButton
        location="Control › Toolbar › Sound"
        className={buttons['button']}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title={t('control.toolbar.sound.help')}
        onClick={() => {
          setOpen(!isOpen)
        }}
      >
        <span aria-hidden="true">{anyOn ? '🔊' : '🔇'}</span>
        {t('control.toolbar.sound')}
      </LoggedButton>
      {isOpen && (
        <div className={styles['menu']} role="menu" aria-label={t('control.toolbar.sound')}>
          {item(t('control.toolbar.sound.effects'), sound.effectsEnabled, (enabled) => {
            sendSettings({ type: 'setSoundEffectsEnabled', enabled })
          })}
          {item(t('control.toolbar.sound.music'), sound.musicEnabled, (enabled) => {
            sendSettings({ type: 'setMusicEnabled', enabled })
          })}
        </div>
      )}
    </div>
  )
}
