import { useAppView } from '../../hooks/useApp'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { WaitingForGame } from './WaitingForGame'

/** The TV / projector window (Macpardy's `display` scene). */
export function DisplayWindow() {
  const view = useAppView()
  return (
    <LogProvider logger={log.display}>
      {view === undefined || !view.hasSelectedGame ? <WaitingForGame /> : null}
    </LogProvider>
  )
}
