import type { LoadProblemItem } from '../../../../shared/ipc'
import buttons from '../../../components/shared/buttons.module.css'
import { Dialog } from '../../../components/shared/Dialog'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { t } from '../../../i18n/t'
import styles from './BoardLoadErrorDialog.module.css'

/** Every problem in a board that didn't open; nothing was loaded (Macpardy `BoardLoadErrorView`). */
export function BoardLoadErrorDialog({
  fileName,
  problems,
  onDismiss,
}: {
  readonly fileName: string
  readonly problems: readonly LoadProblemItem[]
  readonly onDismiss: () => void
}) {
  return (
    <Dialog
      name="Launch › Board load error"
      title={`⚠ ${t('board_load.error_title', [fileName])}`}
      message={t('board_load.error_detail')}
      onCancel={onDismiss}
      width={520}
      actions={
        <LoggedButton
          location="Launch › Board load error › OK"
          className={`${buttons['button']} ${buttons['gold']}`}
          autoFocus
          onClick={onDismiss}
        >
          {t('common.ok')}
        </LoggedButton>
      }
    >
      <ul className={styles['problems']}>
        {problems.map((problem, index) => (
          <li key={index} className={styles['problem']}>
            {problem.location !== undefined && (
              <span className={styles['location']}>{problem.location}</span>
            )}
            <span className={styles['message']}>{problem.message}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
