import { useAppView } from '../../hooks/useApp'
import { t } from '../../i18n/t'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { fontSize, spacing } from '../../theme/theme'
import styles from './ControlWindow.module.css'

/** The host's Control window. The launch screen and game screens arrive with #4's UI work. */
export function ControlWindow() {
  const view = useAppView()
  return (
    <LogProvider logger={log.control}>
      <main className={styles['root']} style={{ padding: spacing.large }}>
        <h1 className={styles['title']} style={{ fontSize: fontSize.title }}>
          {t('app.name')}
        </h1>
        {view !== undefined && <p data-phase={view.game.phase} />}
      </main>
    </LogProvider>
  )
}
