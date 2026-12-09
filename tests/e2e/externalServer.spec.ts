// A game through a real self-hosted buzzer server (Macpardy-Buzzer-Server). Runs only when the
// server is up: CI builds it at the pinned tag and sets the variables below.
//
//   OPENPARDY_E2E_SERVER_URL    http://127.0.0.1:8472 (loopback may use plain http)
//   OPENPARDY_E2E_SERVER_TOKEN  the server's MACPARDY_HOST_TOKEN
//
// The token goes in through the Settings window and is stored with safeStorage, as for a
// host. On Linux that needs an unlocked keyring, so CI starts gnome-keyring, sets
// XDG_CURRENT_DESKTOP=GNOME and passes
// OPENPARDY_E2E_PASSWORD_STORE=gnome-libsecret.

import { chromium, expect, test } from '@playwright/test'
import { playBuiltInGame, skipWalkthrough } from './flows'
import { freshUserData, launchApp } from './launch'

const serverUrl = process.env['OPENPARDY_E2E_SERVER_URL'] ?? ''
const token = process.env['OPENPARDY_E2E_SERVER_TOKEN'] ?? ''
const passwordStore = process.env['OPENPARDY_E2E_PASSWORD_STORE'] ?? ''

test.skip(serverUrl === '' || token === '', 'No self-hosted buzzer server configured')

test('hosts a game through a self-hosted buzzer server', async () => {
  const app = await launchApp(
    freshUserData({ 'settings.buzzers.enabled': true }),
    passwordStore === '' ? [] : [`--password-store=${passwordStore}`],
  )
  const browser = await chromium.launch()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)

    // Settings: external server, its address and the host token.
    const settingsPromise = app.waitForEvent('window')
    await control.keyboard.press(process.platform === 'darwin' ? 'Meta+Comma' : 'Control+Comma')
    const settings = await settingsPromise
    // What the keystore looks like to the app, for when the token field stays disabled.
    const keystore = await app.evaluate(async ({ safeStorage }) => ({
      async: await safeStorage.isAsyncEncryptionAvailable(),
      backend: process.platform === 'linux' ? safeStorage.getSelectedStorageBackend() : 'n/a',
    }))
    console.log(`Keystore: async=${String(keystore.async)} backend=${keystore.backend}`)
    expect(keystore.backend, 'Linux needs a Secret Service keyring to save the token').not.toBe(
      'basic_text',
    )
    await settings.getByLabel('External server (phones anywhere)').check()
    const address = settings.getByLabel('Server address')
    await address.fill(serverUrl)
    await address.press('Enter')
    await settings.getByLabel('Host token').fill(token)
    await settings.getByRole('button', { name: 'Save Token' }).click()
    await expect(settings.getByRole('button', { name: 'Remove Saved Token' })).toBeVisible()
    await expect(settings.getByLabel('Host token')).toHaveValue('')
    await settings.close()

    // The server hands out the PIN; the join link is the entered address.
    await playBuiltInGame(control)
    const pinText = control.locator('[data-join-pin]')
    await expect(pinText).toHaveText(/^[A-Z2-9]{6}$/, { timeout: 15_000 })
    const pin = (await pinText.textContent()) ?? ''
    await expect(control.getByText(serverUrl.replace(/^https?:\/\//, ''))).toBeVisible()

    const phone = await (await browser.newContext()).newPage()
    await phone.goto(`${serverUrl}/?code=${pin}`)
    await phone.locator('#teams .team-row').first().getByRole('button', { name: 'Join' }).click()
    await expect(control.getByText('1 of 3 teams have a phone · optional')).toBeVisible()

    // A clue arms the phone through the server; its buzz comes back to the Control window.
    await control.getByRole('button', { name: /Start Game/ }).click()
    await control.getByRole('button', { name: 'Animal Kingdom, $200' }).click()
    await expect(phone.locator('#buzzer')).toHaveText('BUZZ!')
    await phone.locator('#buzzer').click()
    await expect(control.getByText('BUZZED FIRST', { exact: true })).toBeVisible()
    await control.getByRole('button', { name: 'Correct (+200)' }).first().click()
    await control.getByRole('button', { name: /Return to Board/ }).click()
  } finally {
    await browser.close()
    await app.close()
  }
})
