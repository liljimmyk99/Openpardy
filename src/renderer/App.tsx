import { ControlWindow } from './windows/control/ControlWindow'
import { BoardEditorWindow } from './windows/editor/BoardEditor'
import { DisplayWindow } from './windows/display/DisplayWindow'
import { SettingsWindow } from './windows/settings/SettingsWindow'
import { ShortcutsWindow } from './windows/shortcuts/ShortcutsWindow'
import { routeFromHash } from './routing'

export function App() {
  switch (routeFromHash(window.location.hash)) {
    case 'control':
      return <ControlWindow />
    case 'display':
      return <DisplayWindow />
    case 'settings':
      return <SettingsWindow />
    case 'editor':
      return <BoardEditorWindow />
    case 'shortcuts':
      return <ShortcutsWindow />
    case undefined:
      return null
  }
}
