import { memo } from 'react'
import type { LogLine } from '../../../../shared/ipc'
import { t } from '../../../i18n/t'
import { categoryTitleKey, formatRowTime, isProminent } from '../logsWindow.helpers'
import styles from '../LogsWindow.module.css'

/** One line: time, category, message (Macpardy `LogRow`). Warnings and errors are tinted. */
export const LogRow = memo(function LogRow({ line }: { readonly line: LogLine }) {
  return (
    <div className={styles['row']} data-level={line.level}>
      <span className={styles['time']}>{formatRowTime(line.at)}</span>
      <span className={styles['category']}>{t(categoryTitleKey(line.category))}</span>
      <span
        className={
          isProminent(line.level) ? `${styles['message']} ${styles[line.level]}` : styles['message']
        }
      >
        {line.message}
      </span>
    </div>
  )
})
