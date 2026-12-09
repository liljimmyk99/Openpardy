import { UnfilledIndicator } from '../../../../components/shared/UnfilledIndicator'
import { t } from '../../../../i18n/t'
import { useLogCommit } from '../../../../logging/hooks'
import styles from '../../BoardEditor.module.css'

/** The game's title (Macpardy `GameTitleEditor`). */
export function GameTitleEditor({
  title,
  isUnfilled,
  onChange,
}: {
  readonly title: string
  readonly isUnfilled: boolean
  readonly onChange: (title: string) => void
}) {
  const commit = useLogCommit('Editor game title')
  return (
    <label className={styles['row']}>
      <span className={styles['label']}>{t('create.title_label')}</span>
      <UnfilledIndicator isUnfilled={isUnfilled} className={styles['titleField']}>
        <input
          className={styles['textField']}
          value={title}
          placeholder={t('create.title_placeholder')}
          aria-label={t('create.title_accessibility')}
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
