import { SHORTCUTS, type AppShortcut } from '../../../../core/shortcuts/catalog'
import { formatShortcut } from '../../../../core/shortcuts/formatter'
import { isMac } from '../../../hooks/useApp'
import { t } from '../../../i18n/t'
import styles from '../ShortcutsWindow.module.css'

/** One shortcut: its title, and its keys in monospace on the right (Macpardy `ShortcutRow`). */
export function ShortcutRow({ id }: { readonly id: AppShortcut }) {
  return (
    <div className={styles['row']} data-shortcut={id}>
      <dt className={styles['title']}>{t(SHORTCUTS[id].titleKey)}</dt>
      <dd className={styles['keys']}>{formatShortcut(id, isMac)}</dd>
    </div>
  )
}
