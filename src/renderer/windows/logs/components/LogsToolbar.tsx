import { LOG_LEVELS, type LogCategory, type LogLevel } from '../../../../core/logging/logEntry'
import { LOG_CATEGORIES, type LogFilter } from '../../../../core/logging/logFilter'
import type { LogRunView } from '../../../../shared/ipc'
import buttons from '../../../components/shared/buttons.module.css'
import { t } from '../../../i18n/t'
import { categoryTitleKey, formatRunDate, levelTitleKey, LIVE_SOURCE } from '../logsWindow.helpers'
import styles from '../LogsWindow.module.css'

export interface LogsToolbarProps {
  readonly source: string
  readonly runs: readonly LogRunView[]
  readonly onSourceChange: (source: string) => void
  readonly filter: LogFilter
  readonly onFilterChange: (filter: LogFilter) => void
  /** Teams named in the unfiltered source. */
  readonly teams: readonly string[]
  readonly isExporting: boolean
  readonly onExport: () => void
}

const ALL = ''

/** Run, category, level and team pickers, search, and Export Logs… (Macpardy's toolbar). */
export function LogsToolbar({
  source,
  runs,
  onSourceChange,
  filter,
  onFilterChange,
  teams,
  isExporting,
  onExport,
}: LogsToolbarProps) {
  return (
    <div className={styles['toolbar']} role="toolbar">
      <select
        className={styles['picker']}
        aria-label={t('logs.picker.run')}
        title={t('logs.picker.run.help')}
        value={source}
        onChange={(event) => {
          onSourceChange(event.target.value)
        }}
      >
        <option value={LIVE_SOURCE}>{t('logs.run.live')}</option>
        {runs.length > 0 && <hr />}
        {runs.map((run) => (
          <option key={run.fileName} value={run.fileName}>
            {formatRunDate(run.startedAt)}
          </option>
        ))}
      </select>
      <select
        className={styles['picker']}
        aria-label={t('logs.picker.category')}
        title={t('logs.picker.category')}
        value={filter.category ?? ALL}
        onChange={(event) => {
          const value = event.target.value
          onFilterChange({
            ...filter,
            category: value === ALL ? undefined : (value as LogCategory),
          })
        }}
      >
        <option value={ALL}>{t('logs.category.all')}</option>
        <hr />
        {LOG_CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {t(categoryTitleKey(category))}
          </option>
        ))}
      </select>
      <select
        className={styles['picker']}
        aria-label={t('logs.picker.level')}
        title={t('logs.picker.level.help')}
        value={filter.minimumLevel}
        onChange={(event) => {
          onFilterChange({ ...filter, minimumLevel: event.target.value as LogLevel })
        }}
      >
        {LOG_LEVELS.map((level) => (
          <option key={level} value={level}>
            {t(levelTitleKey(level))}
          </option>
        ))}
      </select>
      <select
        className={styles['picker']}
        aria-label={t('logs.picker.team')}
        title={t('logs.picker.team')}
        value={filter.teamName ?? ALL}
        onChange={(event) => {
          const value = event.target.value
          onFilterChange({ ...filter, teamName: value === ALL ? undefined : value })
        }}
      >
        <option value={ALL}>{t('logs.team.all')}</option>
        {teams.length > 0 && <hr />}
        {teams.map((team) => (
          <option key={team} value={team}>
            {team}
          </option>
        ))}
      </select>
      <input
        type="search"
        className={styles['search']}
        placeholder={t('logs.search.prompt')}
        aria-label={t('logs.search.prompt')}
        value={filter.searchText}
        onChange={(event) => {
          onFilterChange({ ...filter, searchText: event.target.value })
        }}
      />
      <button
        type="button"
        className={buttons['button']}
        title={t('logs.button.export.help')}
        disabled={isExporting}
        aria-busy={isExporting}
        onClick={onExport}
      >
        {isExporting ? <span className={styles['spinner']} aria-hidden="true" /> : '⇪'}{' '}
        {t('logs.button.export')}
      </button>
    </div>
  )
}
