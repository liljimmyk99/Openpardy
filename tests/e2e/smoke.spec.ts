import { expect, test } from '@playwright/test'
import { launchApp } from './launch'

// The page's globals, seen from a test file that has no DOM types.
type PageGlobals = Record<string, unknown> & {
  open(url: string): unknown
  location: { href: string }
}

test('opens an empty Control window with secure defaults', async () => {
  const app = await launchApp()
  try {
    const page = await app.firstWindow()
    const heading = page.getByRole('heading', { name: 'OPENPARDY!', exact: true })

    await expect(page).toHaveTitle('Openpardy')
    await expect(heading).toBeVisible()
    expect(page.url()).toMatch(/^file:.*index\.html#\/control$/)

    // No Node in the renderer; only the typed preload API.
    const globals = await page.evaluate(() => {
      const scope = globalThis as unknown as PageGlobals
      const api = scope['openpardy'] as { platform?: unknown } | undefined
      return {
        require: typeof scope['require'],
        process: typeof scope['process'],
        platform: api?.platform,
      }
    })
    expect(globals).toEqual({
      require: 'undefined',
      process: 'undefined',
      platform: process.platform,
    })

    // window.open is denied and navigating away is blocked.
    const openResult = await page.evaluate(() => {
      const scope = globalThis as unknown as PageGlobals
      return scope.open('https://example.com') === null
    })
    expect(openResult).toBe(true)

    const windowCount = await app.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
    )
    expect(windowCount).toBe(1)

    // Last, because Playwright then waits on the cancelled navigation, so ask main for the URL.
    // A local file loads at once, so an unblocked navigation would show up within the wait.
    await page.evaluate(() => {
      const scope = globalThis as unknown as PageGlobals
      const [base] = scope.location.href.split('#')
      scope.location.href = `${base ?? ''}?navigated=1`
    })
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    const url = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.getURL(),
    )
    expect(url).toMatch(/^file:.*index\.html#\/control$/)
  } finally {
    await app.close()
  }
})
