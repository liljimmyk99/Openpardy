import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  applyFilter,
  DEFAULT_LOG_FILTER,
  teamNames,
  type LogFilter,
} from '../../../core/logging/logFilter'
import type { LogLine, LogRunView } from '../../../shared/ipc'
import { Dialog } from '../../components/shared/Dialog'
import buttons from '../../components/shared/buttons.module.css'
import { isMac } from '../../hooks/useApp'
import { useLiveLogs } from '../../hooks/useLogs'
import { t } from '../../i18n/t'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { LogRow } from './components/LogRow'
import { LogsToolbar } from './components/LogsToolbar'
import { isAtBottom, LIVE_SOURCE } from './logsWindow.helpers'
import styles from './LogsWindow.module.css'

/**
 * The Logs window (Macpardy `LogsView`): this launch's lines live, or an earlier launch's file,
 * filtered by category, level, team and search. It follows new lines while scrolled to the
 * bottom; scrolling up stops that and shows Jump to Latest. Text is selectable for copying.
 */
export function LogsWindow() {
  return (
    <LogProvider logger={log.control}>
      <LogsView />
    </LogProvider>
  )
}

function LogsView() {
  const live = useLiveLogs()
  const [source, setSource] = useState(LIVE_SOURCE)
  const [runs, setRuns] = useState<readonly LogRunView[]>([])
  const [loaded, setLoaded] = useState<readonly LogLine[]>([])
  const [filter, setFilter] = useState<LogFilter>(DEFAULT_LOG_FILTER)
  const [following, setFollowing] = useState(true)
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState<string>()
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void window.openpardy.logs.listRuns().then(setRuns)
  }, [])

  const sourceLines = source === LIVE_SOURCE ? live : loaded
  const visible = useMemo(() => applyFilter(filter, sourceLines), [filter, sourceLines])
  const teams = useMemo(() => teamNames(sourceLines), [sourceLines])

  const scrollToBottom = useCallback(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [])

  const changeSource = (next: string) => {
    setSource(next)
    if (next === LIVE_SOURCE) {
      setLoaded([])
      setFollowing(true)
      return
    }
    void window.openpardy.logs.readRun(next).then((lines) => {
      setLoaded(lines)
      // A team that isn't in this run would hide every line.
      setFilter((current) =>
        current.teamName !== undefined && !teamNames(lines).includes(current.teamName)
          ? { ...current, teamName: undefined }
          : current,
      )
      setFollowing(true)
    })
  }

  // New lines while following: stay at the bottom.
  const lastId = visible.at(-1)?.id
  useLayoutEffect(() => {
    if (following) scrollToBottom()
  }, [lastId, following, scrollToBottom])

  const exportLogs = () => {
    setIsExporting(true)
    void window.openpardy.logs
      .exportLogs()
      .then((result) => {
        if (result.status === 'failed') setExportError(result.message)
      })
      .finally(() => {
        setIsExporting(false)
      })
  }

  return (
    <main className={styles['root']} aria-label={t('logs.window.title')}>
      <LogsToolbar
        source={source}
        runs={runs}
        onSourceChange={changeSource}
        filter={filter}
        onFilterChange={setFilter}
        teams={teams}
        isExporting={isExporting}
        onExport={exportLogs}
      />
      <div className={styles['status']}>
        <span>{t('logs.subtitle.count', [visible.length, sourceLines.length])}</span>
        {/* The save panel shows this note on macOS only. */}
        {!isMac && <span>{t('logs.export.privacy_note')}</span>}
      </div>
      <div
        ref={listRef}
        className={styles['list']}
        role="log"
        aria-live="off"
        onScroll={(event) => {
          setFollowing(isAtBottom(event.currentTarget))
        }}
      >
        {visible.map((line) => (
          <LogRow key={line.id} line={line} />
        ))}
      </div>
      {visible.length === 0 && (
        <div className={styles['empty']}>
          <h2 className={styles['emptyTitle']}>{t('logs.empty.title')}</h2>
          <p>{t(sourceLines.length === 0 ? 'logs.empty.no_lines' : 'logs.empty.filtered')}</p>
        </div>
      )}
      {!following && visible.length > 0 && (
        <button
          type="button"
          className={`${buttons['button']} ${buttons['gold']} ${styles['jump']}`}
          onClick={() => {
            setFollowing(true)
            scrollToBottom()
          }}
        >
          ⤓ {t('logs.button.jump_to_latest')}
        </button>
      )}
      {exportError !== undefined && (
        <Dialog
          name="Logs › Export error alert"
          title={t('logs.export.error.title')}
          message={exportError}
          onCancel={() => {
            setExportError(undefined)
          }}
          actions={
            <button
              type="button"
              className={buttons['button']}
              onClick={() => {
                setExportError(undefined)
              }}
            >
              {t('common.ok')}
            </button>
          }
        />
      )}
    </main>
  )
}
