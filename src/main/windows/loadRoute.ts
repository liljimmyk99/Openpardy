import { join } from 'node:path'
import { app, type BrowserWindow } from 'electron'

/** Loads `index.html#/<route>`: the dev server while developing, the built file otherwise. */
export function loadRoute(window: BrowserWindow, route: string): Promise<void> {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devServerUrl !== undefined && devServerUrl !== '') {
    return window.loadURL(`${devServerUrl}#/${route}`)
  }
  return window.loadFile(join(__dirname, '../renderer/index.html'), { hash: `/${route}` })
}

/** The built preload script every window uses. */
export function preloadPath(): string {
  return join(__dirname, '../preload/index.js')
}
