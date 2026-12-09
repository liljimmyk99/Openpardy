import { useEffect } from 'react'
import { send, useAppView } from '../../hooks/useApp'
import { isEditable } from '../../hooks/useShortcuts'
import { log } from '../../logging/log'
import { LogProvider } from '../../logging/LogContext'
import { useSoundPlayer } from '../../sound/useSoundPlayer'
import { BoardOpenDialogs } from './dialogs/BoardOpenDialogs'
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
      <ControlMenuCommands
        canUndoScore={view.game.canUndoScore}
        canRedoScore={view.game.canRedoScore}
      />
      {view.hasSelectedGame ? <ControlView view={view} /> : <LaunchScreen view={view} />}
      {view.walkthroughPresented && !view.hasSelectedGame && <Walkthrough />}
      <BoardOpenDialogs />
    </LogProvider>
  )
}

/**
 * Edit ▸ Undo / Redo while Control has focus: the focused text field's own undo when one is
 * being typed in (a team name), otherwise the score steps (Macpardy's window undo manager).
 */
function ControlMenuCommands({
  canUndoScore,
  canRedoScore,
}: {
  readonly canUndoScore: boolean
  readonly canRedoScore: boolean
}) {
  useEffect(
    () =>
      window.openpardy.menu.onCommand((command) => {
        if (command.type !== 'undo' && command.type !== 'redo') return
        if (isEditable(document.activeElement)) {
          // eslint-disable-next-line @typescript-eslint/no-deprecated -- the only way to run a field's own undo from a menu
          document.execCommand(command.type)
          return
        }
        if (command.type === 'undo' && canUndoScore) send({ type: 'undoScore' })
        if (command.type === 'redo' && canRedoScore) send({ type: 'redoScore' })
      }),
    [canUndoScore, canRedoScore],
  )
  return null
}
