import { useState } from 'react'
import { sendSettings } from '../../../../hooks/useSettings'
import { t } from '../../../../i18n/t'
import { useLogCommit } from '../../../../logging/hooks'
import styles from '../../SettingsWindow.module.css'

/**
 * One starting team's name (Macpardy `TeamNameField`). Commits on Return or when it loses
 * focus; empty means the built-in "Team N".
 */
export function TeamNameField({
  index,
  name,
  maxLength,
}: {
  readonly index: number
  readonly name: string
  readonly maxLength: number
}) {
  const number = index + 1
  const logCommit = useLogCommit(`Settings › Game › Team ${number} name`)
  const [draft, setDraft] = useState(name)
  const commit = () => {
    if (draft.trim() === name) return
    logCommit(draft)
    sendSettings({ type: 'setTeamName', index, name: draft })
  }
  return (
    <label className={styles['row']}>
      <span className={styles['label']}>{t('settings.game.team_name', [number])}</span>
      <input
        className={`${styles['textField']} ${styles['field']}`}
        maxLength={maxLength}
        placeholder={t('team.default_name', [number])}
        value={draft}
        onChange={(event) => {
          setDraft(event.currentTarget.value)
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit()
        }}
      />
    </label>
  )
}
