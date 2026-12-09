import { useSettingsView } from '../../hooks/useSettings'
import { t } from '../../i18n/t'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { BuzzerSettingsPane } from './buzzers/BuzzerSettingsPane'
import styles from './SettingsWindow.module.css'

/**
 * The Settings window (Macpardy `SettingsView`). Only the Buzzers pane so far; the Game and
 * Sound panes join it with #7 as more tabs.
 */
export function SettingsWindow() {
  const view = useSettingsView()
  if (view === undefined) return null
  return (
    <LogProvider logger={log.control}>
      <div className={styles['root']}>
        <nav className={styles['tabs']} aria-label={t('window.settings.title')}>
          <span className={styles['tab']} aria-current="page">
            {t('settings.tab.buzzers')}
          </span>
        </nav>
        <main className={styles['pane']}>
          <BuzzerSettingsPane settings={view.buzzers} />
        </main>
      </div>
    </LogProvider>
  )
}
