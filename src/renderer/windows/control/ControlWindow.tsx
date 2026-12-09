import { useAppView } from '../../hooks/useApp'
import { openSettings } from '../../hooks/useSettings'
import { useShortcuts } from '../../hooks/useShortcuts'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { useSoundPlayer } from '../../sound/useSoundPlayer'
import { ControlView } from './game/ControlView'
import { LaunchScreen } from './launch/LaunchScreen'
import { Walkthrough } from './walkthrough/Walkthrough'

/** The host's window (Macpardy's `control` scene): the launch screen, then the game. */
export function ControlWindow() {
  const view = useAppView()
  // Sound plays from the Control window only (PORTING.md §3.1).
  useSoundPlayer()
  if (view === undefined) return null
  return (
    <LogProvider logger={log.control}>
      <WindowShortcuts />
      {view.hasSelectedGame ? <ControlView view={view} /> : <LaunchScreen view={view} />}
      {view.walkthroughPresented && !view.hasSelectedGame && <Walkthrough />}
    </LogProvider>
  )
}

/**
 * ⌘, (Ctrl+,) opens Settings and ⌘N (Ctrl+N) the board editor from anywhere in the Control
 * window, until the app menus do (File ▸ New Board in Macpardy).
 */
function WindowShortcuts() {
  useShortcuts({
    settings: openSettings,
    newBoard: () => {
      void window.openpardy.editor.open({ kind: 'new' })
    },
  })
  return null
}
