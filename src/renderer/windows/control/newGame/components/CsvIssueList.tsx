import type { CsvIssueItem } from '../../../../../shared/ipc'
import { t } from '../../../../i18n/t'
import styles from '../NewGameDialog.module.css'

/**
 * Every problem in an uploaded CSV with the row and column to fix, or with `isWarning` the cells
 * that are allowed but worth a second look (Macpardy `CSVIssueList`).
 */
export function CsvIssueList({
  issues,
  isWarning = false,
}: {
  readonly issues: readonly CsvIssueItem[]
  readonly isWarning?: boolean
}) {
  return (
    <div className={styles['issues']}>
      <p className={styles['issuesTitle']}>
        <span className={isWarning ? styles['warningIcon'] : styles['errorIcon']}>
          {isWarning ? 'ⓘ' : '⚠'}
        </span>{' '}
        {t(isWarning ? 'new_game.csv.warning_title' : 'new_game.csv.errors_title', [issues.length])}
      </p>
      <ul className={styles['issueList']}>
        {issues.map((issue, index) => (
          <li key={index} className={`${styles['issue']} ${isWarning ? styles['warning'] : ''}`}>
            {issue.location !== undefined && (
              <span className={styles['issueLocation']}>{issue.location}</span>
            )}
            <span className={styles['issueMessage']}>{issue.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
