// Phones join through the real buzzer page, served by the built app, in Playwright's Chromium.
import { createServer } from 'node:net'
import { chromium, expect, test, type Browser, type Page } from '@playwright/test'
import type { OpenpardyApi } from '../../src/shared/api'
import { playBuiltInGame, skipWalkthrough } from './flows'
import { freshUserData, launchApp } from './launch'

/** A port nothing listens on right now. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      server.close(() => {
        resolve(port)
      })
    })
  })
}

/** A phone on the join link that picked the team in row `teamIndex`. */
async function phoneJoining(browser: Browser, url: string, teamIndex: number): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  await page.goto(url)
  const join = page.locator('#teams .team-row').nth(teamIndex).getByRole('button', { name: 'Join' })
  await join.click()
  await expect(page.locator('#buzzer')).toBeVisible()
  return page
}

test('phones join, buzz in, wager and answer the Final', async () => {
  const port = await freePort()
  const app = await launchApp(
    freshUserData({ 'settings.buzzers.enabled': true, 'settings.buzzers.port': port }),
  )
  const browser = await chromium.launch()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await playBuiltInGame(control)

    // Setup shows the PIN; phones use the loopback address so the test needs no network.
    const pinText = control.locator('[data-join-pin]')
    await expect(pinText).toHaveText(/^[A-Z2-9]{6}$/)
    const pin = (await pinText.textContent()) ?? ''
    const joinUrl = `http://127.0.0.1:${port}/?code=${pin}`

    const displayPromise = app.waitForEvent('window')
    await control.getByRole('button', { name: /Show Display/ }).click()
    const display = await displayPromise
    await expect(display.getByText(pin)).toBeVisible()

    const red = await phoneJoining(browser, joinUrl, 0)
    const blue = await phoneJoining(browser, joinUrl, 1)
    await expect(control.getByText('2 of 3 teams have a phone · optional')).toBeVisible()
    await expect(display.getByText('✓ Connected')).toHaveCount(2)

    // A clue arms the buzzers. Red buzzes first, is marked wrong and locked out; Blue re-arms.
    await control.getByRole('button', { name: /Start Game/ }).click()
    await expect(control.getByRole('button', { name: /^Buzzers · / })).toContainText('2/3')
    await control.getByRole('button', { name: 'Animal Kingdom, $200' }).click()
    await expect(red.locator('#buzzer')).toHaveText('BUZZ!')
    await red.locator('#buzzer').click()
    await expect(red.locator('#buzzer')).toHaveText('You’re up!')
    await expect(control.getByText('BUZZED FIRST', { exact: true })).toBeVisible()
    await control.getByRole('button', { name: 'Wrong (-200)' }).first().click()
    await expect(red.locator('#buzzer')).toHaveText('Locked out')
    await expect(blue.locator('#buzzer')).toHaveText('BUZZ!')
    await blue.locator('#buzzer').click()
    await expect(blue.locator('#buzzer')).toHaveText('You’re up!')
    await control.getByRole('button', { name: 'Correct (+200)' }).nth(1).click()
    await control.getByRole('button', { name: /Return to Board/ }).click()

    // The join screen goes over the board, and away again when the phase changes.
    await control.keyboard.press(process.platform === 'darwin' ? 'Meta+j' : 'Control+j')
    await expect(display.getByText('Grab a buzzer!')).toBeVisible()

    // Final: Blue (the only team above $0) wagers and answers from its phone.
    await control.getByRole('button', { name: /Next Round/ }).click()
    await control.getByRole('button', { name: /Final Openpardy/ }).click()
    await expect(display.getByText('Grab a buzzer!')).toBeHidden()
    await expect(blue.getByText('Your wager (max $200)')).toBeVisible()
    await blue.locator('.wager-input').fill('150')
    await blue.getByRole('button', { name: 'Lock in wager' }).click()
    await expect(control.getByText('Wagered $150')).toBeVisible()

    await control.getByRole('button', { name: 'Reveal Question' }).click()
    await blue.locator('#answerInput').fill('What is Ohio?')
    await blue.locator('#answerSubmit').click()
    await expect(control.getByText('What is Ohio?')).toBeVisible()

    // Red's phone drops: the Display flags the team.
    await red.close()
    await expect(display.getByText('Disconnected')).toBeVisible()

    await control.getByRole('button', { name: 'Reveal Answer' }).click()
    await control.getByRole('button', { name: 'Complete Game' }).click()
    await expect(blue.getByText('Game over. Enter the new Game PIN to play again.')).toBeVisible()
  } finally {
    await browser.close()
    await app.close()
  }
})

test('turning buzzers off mid-game ends the phones’ session; on again gives a new PIN', async () => {
  const port = await freePort()
  const app = await launchApp(
    freshUserData({ 'settings.buzzers.enabled': true, 'settings.buzzers.port': port }),
  )
  const browser = await chromium.launch()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await playBuiltInGame(control)
    const pinText = control.locator('[data-join-pin]')
    await expect(pinText).toHaveText(/^[A-Z2-9]{6}$/)
    const firstPin = (await pinText.textContent()) ?? ''
    const phone = await phoneJoining(browser, `http://127.0.0.1:${port}/?code=${firstPin}`, 0)

    // The Settings window comes later; this is the intent its Buzzers switch sends.
    const setEnabled = (enabled: boolean) =>
      control.evaluate((value) => {
        const api = (globalThis as unknown as { openpardy: OpenpardyApi }).openpardy
        api.app.send({ type: 'setBuzzersEnabled', enabled: value })
      }, enabled)

    await setEnabled(false)
    await expect(control.getByText('Phone buzzers are off')).toBeVisible()
    await expect(phone.getByText('Game over. Enter the new Game PIN to play again.')).toBeVisible()

    await setEnabled(true)
    await expect(pinText).toHaveText(/^[A-Z2-9]{6}$/)
    await expect(pinText).not.toHaveText(firstPin)
  } finally {
    await browser.close()
    await app.close()
  }
})
