// Steps shared by the e2e specs.
import { expect, type Page } from '@playwright/test'

/** Closes the first-run walkthrough, which a fresh user-data folder always shows. */
export async function skipWalkthrough(control: Page): Promise<void> {
  await control.getByRole('button', { name: 'Skip' }).click()
  await expect(control.getByRole('dialog')).toBeHidden()
}

/** Launch → Play → the first built-in game → team setup. */
export async function playBuiltInGame(control: Page): Promise<void> {
  await control.getByRole('button', { name: /^Play/ }).click()
  await control.getByRole('dialog').getByRole('button', { name: 'Classic Game 1' }).click()
  await expect(control.locator('[data-phase="setup"]')).toBeAttached()
}
