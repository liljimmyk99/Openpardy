import { shortcutAreaTitleKey, shortcutGroups } from '../../../core/shortcuts/catalog'
import { t } from '../../i18n/t'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { ShortcutRow } from './components/ShortcutRow'
import styles from './ShortcutsWindow.module.css'

/**
 * The Keyboard Shortcuts window (Macpardy `KeyboardShortcutsView`): every shortcut in the
 * catalog, one section per area, drawn the way this OS writes them (⌘ glyphs or Ctrl+).
 */
export function ShortcutsWindow() {
  return (
    <LogProvider logger={log.control}>
      <main className={styles['root']} aria-label={t('shortcuts.window.title')}>
        {shortcutGroups().map((group) => (
          <section key={group.area} className={styles['section']}>
            <h2 className={styles['heading']}>{t(shortcutAreaTitleKey(group.area))}</h2>
            <dl className={styles['rows']}>
              {group.shortcuts.map((id) => (
                <ShortcutRow key={id} id={id} />
              ))}
            </dl>
          </section>
        ))}
      </main>
    </LogProvider>
  )
}
