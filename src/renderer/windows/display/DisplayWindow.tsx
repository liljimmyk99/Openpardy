import { useAppView } from '../../hooks/useApp'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { Presentation } from './presentation/Presentation'
import { WaitingForGame } from './WaitingForGame'

/** The TV / projector window (Macpardy's `display` scene). */
export function DisplayWindow() {
  const view = useAppView()
  return (
    <LogProvider logger={log.display}>
      {view === undefined || !view.hasSelectedGame ? (
        <WaitingForGame />
      ) : (
        <Presentation
          state={view.game}
          buzzer={view.availability.canOpenBuzzers ? view.buzzer : undefined}
        />
      )}
    </LogProvider>
  )
}
