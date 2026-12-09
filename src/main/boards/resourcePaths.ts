import path from 'node:path'
import { app } from 'electron'

/** `resources/<name>` in the repo in dev, next to the app in a packaged build. */
function resourceDirectory(name: string): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, name)
    : path.join(app.getAppPath(), 'resources', name)
}

/** Where the built-in games live. */
export function bundledGamesDirectory(): string {
  return resourceDirectory('games')
}

/** The phone page the built-in buzzer server serves (vendored, PORTING.md D5). */
export function buzzerPagePath(): string {
  return path.join(resourceDirectory('buzzer'), 'buzzer.html')
}
