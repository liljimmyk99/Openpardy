import { ControlWindow } from './windows/control/ControlWindow'
import { routeFromHash } from './routing'

export function App() {
  switch (routeFromHash(window.location.hash)) {
    case 'control':
      return <ControlWindow />
    case undefined:
      return null
  }
}
