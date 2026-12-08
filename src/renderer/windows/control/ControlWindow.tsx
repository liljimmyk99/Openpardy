import { useAppView } from '../../hooks/useApp'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { ControlView } from './game/ControlView'
import { LaunchScreen } from './launch/LaunchScreen'
import { Walkthrough } from './walkthrough/Walkthrough'

/** The host's window (Macpardy's `control` scene): the launch screen, then the game. */
export function ControlWindow() {
  const view = useAppView()
  if (view === undefined) return null
  return (
    <LogProvider logger={log.control}>
      {view.hasSelectedGame ? <ControlView view={view} /> : <LaunchScreen view={view} />}
      {view.walkthroughPresented && !view.hasSelectedGame && <Walkthrough />}
    </LogProvider>
  )
}
