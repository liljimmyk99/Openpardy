import type { WebPreferences } from 'electron'

/** The webPreferences every app window uses. See AGENTS.md › Electron security. */
export function secureWebPreferences(preloadPath: string): WebPreferences {
  return {
    preload: preloadPath,
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    navigateOnDragDrop: false,
    // The Display keeps counting down and the Control keeps showing buzzes while another
    // window (or the projector's full-screen Display) is in front.
    backgroundThrottling: false,
  }
}
