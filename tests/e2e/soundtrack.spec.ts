import { copyFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { clickMenu, skipWalkthrough, stubOpenDialog } from './flows'
import { freshUserData, launchApp } from './launch'

test('your own audio file is added, plays from the Control window, survives a restart and is removed', async () => {
  const source = path.join(mkdtempSync(path.join(tmpdir(), 'openpardy-track-')), 'party mix.wav')
  copyFileSync(path.join(__dirname, '../../resources/sounds/incorrect.wav'), source)
  const userData = freshUserData()
  let app = await launchApp(userData)
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await stubOpenDialog(app, source)
    await control.getByRole('button', { name: /^Play/ }).click()
    await control.getByRole('dialog').getByRole('button', { name: 'Classic Game 1' }).click()
    await control.getByRole('button', { name: /^Music:/ }).click()
    await control.getByRole('button', { name: /Add Your Own/ }).click()
    await expect(control.getByRole('button', { name: 'Music: party mix.wav' })).toBeVisible()
    await expect(control.getByRole('button', { name: /^party mix\.wav/ }).first()).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // (.first(): the board list; the Final list offers it too.)
    // The page can load the kept copy through the music scheme (CSP media-src included).
    // A string, since the e2e project has no DOM types.
    const loaded = await control.evaluate(`new Promise((resolve) => {
      const audio = new Audio('openpardy-music://custom/1')
      audio.addEventListener('canplaythrough', () => resolve(true))
      audio.addEventListener('error', () => resolve(false))
      audio.load()
    })`)
    expect(loaded).toBe(true)
  } finally {
    await app.close()
  }

  app = await launchApp(userData)
  try {
    const control = await app.firstWindow()
    await expect(control.getByRole('button', { name: /^Play/ })).toBeVisible()
    const settingsPromise = app.waitForEvent('window')
    await clickMenu(app, 'app.settings')
    const settings = await settingsPromise
    await expect(settings.getByRole('button', { name: /^party mix\.wav/ }).first()).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await settings.getByRole('button', { name: 'Remove' }).click()
    await expect(settings.getByRole('button', { name: /^Board Room/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  } finally {
    await app.close()
  }
})
