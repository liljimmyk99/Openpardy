import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'
import { secureWebPreferences } from './webPreferences'

/** Loads `index.html#/<route>`: the dev server while developing, the built file otherwise. */
export function loadRoute(window: BrowserWindow, route: string): Promise<void> {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devServerUrl !== undefined && devServerUrl !== '') {
    return window.loadURL(`${devServerUrl}#/${route}`)
  }
  return window.loadFile(join(__dirname, '../renderer/index.html'), { hash: `/${route}` })
}

/** The host's Control window. Closing it quits the app. */
export function createControlWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    show: false,
    webPreferences: secureWebPreferences(join(__dirname, '../preload/index.js')),
  })
  window.once('ready-to-show', () => {
    window.show()
  })
  void loadRoute(window, 'control')
  return window
}
