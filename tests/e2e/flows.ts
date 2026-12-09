// Steps shared by the e2e specs.
import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'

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

/**
 * Makes the next save panels answer with `filePath` (or cancel when undefined), so specs don't
 * hang on a native dialog.
 */
export async function stubSaveDialog(app: ElectronApplication, filePath?: string): Promise<void> {
  await app.evaluate(({ dialog }, path) => {
    const answer = () =>
      Promise.resolve(
        path === undefined ? { canceled: true, filePath: '' } : { canceled: false, filePath: path },
      )
    dialog.showSaveDialog = answer
  }, filePath)
}

/** Makes the next open panels pick `filePath`. */
export async function stubOpenDialog(app: ElectronApplication, filePath: string): Promise<void> {
  await app.evaluate(({ dialog }, path) => {
    const answer = () => Promise.resolve({ canceled: false, filePaths: [path] })
    dialog.showOpenDialog = answer
  }, filePath)
}

/** Asks the editor window to close, as its close button does. */
export async function closeEditorWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()
      .find((window) => window.getTitle() === 'Create Openpardy Game')
      ?.close()
  })
}

/**
 * Clicks a button that closes its own window and waits for the window to go. The click can
 * reject with "Target page… has been closed" when the window goes before Playwright finishes
 * the click (Linux does this), which is the expected outcome here.
 */
export async function clickToClose(page: Page, button: Locator): Promise<void> {
  const closed = page.isClosed() ? Promise.resolve() : page.waitForEvent('close')
  await button.click().catch((error: unknown) => {
    if (!page.isClosed()) throw error
  })
  await closed
}
