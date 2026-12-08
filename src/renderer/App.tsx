import { ControlWindow } from './windows/control/ControlWindow'
import { DisplayWindow } from './windows/display/DisplayWindow'
import { routeFromHash } from './routing'

export function App() {
  switch (routeFromHash(window.location.hash)) {
    case 'control':
      return <ControlWindow />
    case 'display':
      return <DisplayWindow />
    case undefined:
      return null
  }
}
