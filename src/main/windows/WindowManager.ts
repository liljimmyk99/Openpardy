// The app's windows (Macpardy's scenes): Control, always open, and Display, opened with Show
// Display (⌘D) and reused after that. Closing Control quits the app, as in Macpardy; closing
// Display just closes it. Settings opens with ⌘, (Ctrl+,) or from the Buzzers popover. The editor,
// logs and shortcuts windows join in later issues.

import { app, BrowserWindow, screen } from 'electron'
import { t } from '../i18n'
import { AppLogger } from '../logging/AppLogger'
import { loadRoute, preloadPath } from './loadRoute'
import { secureWebPreferences } from './webPreferences'

export type WindowKind = 'control' | 'display' | 'settings'

interface WindowSpec {
  readonly width: number
  readonly height: number
  readonly minWidth: number
  readonly minHeight: number
  readonly title: string
}

const SPECS: Record<WindowKind, WindowSpec> = {
  control: { width: 1200, height: 900, minWidth: 900, minHeight: 600, title: t('app.name') },
  display: {
    width: 1920,
    height: 1080,
    minWidth: 640,
    minHeight: 360,
    title: t('window.display.title'),
  },
  settings: {
    width: 620,
    height: 640,
    minWidth: 480,
    minHeight: 420,
    title: t('window.settings.title'),
  },
}

export class WindowManager {
  readonly #windows = new Map<WindowKind, BrowserWindow>()

  get control(): BrowserWindow | undefined {
    return this.#live('control')
  }

  get display(): BrowserWindow | undefined {
    return this.#live('display')
  }

  /** Opens the window, or brings it forward (restoring it when minimized). */
  show(kind: WindowKind): BrowserWindow {
    const existing = this.#live(kind)
    if (existing) {
      if (existing.isMinimized()) existing.restore()
      existing.show()
      existing.focus()
      AppLogger.control.debug(`nav: ${kind} window brought forward`)
      return existing
    }
    const window = this.#create(kind)
    this.#windows.set(kind, window)
    AppLogger.control.debug(`nav: ${kind} window opened`)
    return window
  }

  #live(kind: WindowKind): BrowserWindow | undefined {
    const window = this.#windows.get(kind)
    return window && !window.isDestroyed() ? window : undefined
  }

  #create(kind: WindowKind): BrowserWindow {
    const spec = SPECS[kind]
    // Fit the default size to the screen; the host moves Display to the TV and goes full screen.
    const area = screen.getPrimaryDisplay().workAreaSize
    const window = new BrowserWindow({
      width: Math.min(spec.width, area.width),
      height: Math.min(spec.height, area.height),
      minWidth: spec.minWidth,
      minHeight: spec.minHeight,
      title: spec.title,
      show: false,
      backgroundColor: '#0a1f61',
      webPreferences: secureWebPreferences(preloadPath()),
    })
    // Keep our title rather than the page's.
    window.on('page-title-updated', (event) => {
      event.preventDefault()
    })
    window.once('ready-to-show', () => {
      window.show()
    })
    window.on('closed', () => {
      this.#windows.delete(kind)
      AppLogger.control.debug(`nav: ${kind} window closed`)
      // Closing Control quits the app, with Display open or not (Macpardy's app delegate).
      if (kind === 'control') app.quit()
    })
    void loadRoute(window, kind)
    return window
  }
}
