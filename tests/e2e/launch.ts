import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron as electron, type ElectronApplication } from '@playwright/test'

/**
 * A fresh user-data folder, so a test never sees the user's (or another test's) save. Phone
 * buzzers are off unless a test asks for them, so specs don't all listen on port 8472.
 */
export function freshUserData(settings: Record<string, unknown> = {}): string {
  const folder = mkdtempSync(path.join(tmpdir(), 'openpardy-e2e-'))
  writeFileSync(
    path.join(folder, 'settings.json'),
    JSON.stringify({ 'settings.buzzers.enabled': false, ...settings }, null, 2),
  )
  return folder
}

/**
 * Launches the built app against `userData`. `osKeystore` lets `safeStorage` use the real
 * keystore instead of the fixed key Playwright's loader forces on Linux (see osKeystore.cjs).
 */
export function launchApp(
  userData: string = freshUserData(),
  { osKeystore = false }: { readonly osKeystore?: boolean } = {},
): Promise<ElectronApplication> {
  return electron.launch({
    args: [...(osKeystore ? ['-r', path.join(__dirname, 'osKeystore.cjs')] : []), '.'],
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
