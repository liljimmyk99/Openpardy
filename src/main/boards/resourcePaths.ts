import path from 'node:path'
import { app } from 'electron'

/** Where the built-in games live: next to the app in a packaged build, in the repo in dev. */
export function bundledGamesDirectory(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'games')
    : path.join(app.getAppPath(), 'resources', 'games')
}
