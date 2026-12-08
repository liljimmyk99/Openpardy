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
