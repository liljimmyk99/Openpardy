import { UnfilledIndicator } from '../../../../components/shared/UnfilledIndicator'
import { t } from '../../../../i18n/t'
import { useLogCommit } from '../../../../logging/hooks'
import styles from '../../BoardEditor.module.css'

/** The current round's title; blank means the round's name (Macpardy `RoundTitleEditor`). */
export function RoundTitleEditor({
  title,
  roundName,
  isUnfilled,
  onChange,
}: {
  readonly title: string
  readonly roundName: string
  readonly isUnfilled: boolean
  readonly onChange: (title: string) => void
}) {
  const commit = useLogCommit(`Editor ${roundName} title`)
  return (
    <label className={styles['row']}>
      <span className={styles['label']}>{t('create.round_title_label')}</span>
      <UnfilledIndicator isUnfilled={isUnfilled} className={styles['titleField']}>
        <input
          className={styles['textField']}
          value={title}
          placeholder={roundName}
          aria-label={t('create.round_title_accessibility', [roundName])}
          onChange={(event) => {
            onChange(event.target.value)
          }}
          onBlur={(event) => {
            commit(event.target.value)
          }}
        />
      </UnfilledIndicator>
    </label>
  )
}
