import { useState } from 'react'
import { LoggedButton } from '../../components/shared/logging/LoggedButton'
import { useSettingsView } from '../../hooks/useSettings'
import { t, type TranslationKey } from '../../i18n/t'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { BuzzerSettingsPane } from './buzzers/BuzzerSettingsPane'
import { GameSettingsPane } from './game/GameSettingsPane'
import styles from './SettingsWindow.module.css'
import { SoundSettingsPane } from './sound/SoundSettingsPane'

type Tab = 'sound' | 'game' | 'buzzers'

const TABS: readonly { readonly tab: Tab; readonly key: TranslationKey }[] = [
  { tab: 'sound', key: 'settings.tab.sound' },
  { tab: 'game', key: 'settings.tab.game' },
  { tab: 'buzzers', key: 'settings.tab.buzzers' },
]

/**
 * The Settings window (Macpardy `SettingsView`): Sound, Game and Buzzers tabs, opening on
 * Sound. The Display switch is a section of the Game tab, as in Macpardy. Changes apply at
 * once and are saved by main.
 */
export function SettingsWindow() {
  const view = useSettingsView()
  const [tab, setTab] = useState<Tab>('sound')
  if (view === undefined) return null
  return (
    <LogProvider logger={log.control}>
      <div className={styles['root']}>
        <nav className={styles['tabs']} role="tablist" aria-label={t('window.settings.title')}>
          {TABS.map(({ tab: each, key }) => (
            <LoggedButton
              key={each}
              location={`Settings › Tab › ${each}`}
              role="tab"
              aria-selected={tab === each}
              className={styles['tab']}
              onClick={() => {
                if (tab === each) return
                log.control.nav(`Settings tab ${tab} → ${each}`)
                setTab(each)
              }}
            >
              {t(key)}
            </LoggedButton>
          ))}
        </nav>
        <main className={styles['pane']} role="tabpanel">
          {tab === 'sound' && <SoundSettingsPane settings={view.sound} />}
          {tab === 'game' && <GameSettingsPane game={view.game} display={view.display} />}
          {tab === 'buzzers' && <BuzzerSettingsPane settings={view.buzzers} />}
        </main>
      </div>
    </LogProvider>
  )
}
