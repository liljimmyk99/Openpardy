import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron as electron, type ElectronApplication } from '@playwright/test'

/** A fresh user-data folder, so a test never sees the user's (or another test's) save. */
export function freshUserData(): string {
  return mkdtempSync(path.join(tmpdir(), 'openpardy-e2e-'))
}

/** Launches the built app against `userData`. */
export function launchApp(userData: string = freshUserData()): Promise<ElectronApplication> {
  return electron.launch({
    args: ['.'],
    env: { ...process.env, OPENPARDY_USER_DATA: userData },
  })
}

/**
 * Kills the app without a clean quit, as a crash would. On Windows only the main process dies
 * on SIGKILL; its GPU and utility children keep the user-data folder (and the single-instance
 * lock), so the whole tree is killed there.
 */
export async function killApp(app: ElectronApplication): Promise<void> {
  const child = app.process()
  const exited = new Promise<void>((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve()
    else
      child.once('exit', () => {
        resolve()
      })
  })
  if (process.platform === 'win32' && child.pid !== undefined) {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } catch {
      // Already gone.
    }
  } else {
    child.kill('SIGKILL')
  }
  await exited
}
