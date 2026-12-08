import type { BrowserWindow } from 'electron'
import { app, session } from 'electron'
import { createControlWindow } from './windows/createControlWindow'
import { denyAllPermissions, hardenWebContents } from './windows/security'

let controlWindow: BrowserWindow | undefined

function showControlWindow(): void {
  if (controlWindow === undefined || controlWindow.isDestroyed()) {
    controlWindow = createControlWindow()
    controlWindow.on('closed', () => {
      controlWindow = undefined
    })
    return
  }
  if (controlWindow.isMinimized()) controlWindow.restore()
  controlWindow.focus()
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('web-contents-created', (_event, contents) => {
    hardenWebContents(contents)
  })
  app.on('second-instance', showControlWindow)
  // Closing the Control window quits, on macOS too (as in Macpardy).
  app.on('window-all-closed', () => {
    app.quit()
  })
  void app.whenReady().then(() => {
    denyAllPermissions(session.defaultSession)
    showControlWindow()
  })
}
