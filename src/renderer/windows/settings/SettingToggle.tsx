import { useLog } from '../../logging/LogContext'
import styles from './SettingsWindow.module.css'

/** A checkbox row in a settings section; logs `tap: <location>` before `onChange`. */
export function SettingToggle({
  label,
  checked,
  location,
  disabled = false,
  onChange,
}: {
  readonly label: string
  readonly checked: boolean
  readonly location: string
  readonly disabled?: boolean
  readonly onChange: (checked: boolean) => void
}) {
  const logger = useLog()
  return (
    <label className={styles['radio']}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          logger.tap(location)
          onChange(event.currentTarget.checked)
        }}
      />
      {label}
    </label>
  )
}
