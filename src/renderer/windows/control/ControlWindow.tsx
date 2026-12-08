import { t } from '../../i18n/t'
import { fontSize, spacing } from '../../theme/theme'
import styles from './ControlWindow.module.css'

/** The host's Control window. Empty until the launch screen arrives (PORTING.md Phase 4). */
export function ControlWindow() {
  return (
    <main className={styles['root']} style={{ padding: spacing.large }}>
      <h1 className={styles['title']} style={{ fontSize: fontSize.title }}>
        {t('app.name')}
      </h1>
    </main>
  )
}
