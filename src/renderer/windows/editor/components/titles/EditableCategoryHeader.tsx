import { UnfilledIndicator } from '../../../../components/shared/UnfilledIndicator'
import { t } from '../../../../i18n/t'
import { useLogCommit } from '../../../../logging/hooks'
import styles from '../../BoardEditor.module.css'

/** A category's title above its column (Macpardy `EditableCategoryHeaderView`). */
export function EditableCategoryHeader({
  title,
  number,
  isUnfilled,
  onChange,
}: {
  readonly title: string
  /** 1-based position in the round. */
  readonly number: number
  readonly isUnfilled: boolean
  readonly onChange: (title: string) => void
}) {
  const commit = useLogCommit(`Editor category ${number} title`)
  return (
    <UnfilledIndicator isUnfilled={isUnfilled} className={styles['categoryHeader']}>
      <input
        className={styles['categoryInput']}
        value={title}
        placeholder={t('create.category_default_name', [number]).toUpperCase()}
        aria-label={t('create.category_accessibility', [title])}
        onChange={(event) => {
          onChange(event.target.value)
        }}
        onBlur={(event) => {
          commit(event.target.value)
        }}
      />
    </UnfilledIndicator>
  )
}
