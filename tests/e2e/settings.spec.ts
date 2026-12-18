import { expect, test } from '@playwright/test'
import { clickMenu, skipWalkthrough } from './flows'
import { freshUserData, launchApp } from './launch'

test('Settings panes change, stay in step with the Sound menu, and persist', async () => {
  const userData = freshUserData()
  let app = await launchApp(userData)
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)

    const settingsPromise = app.waitForEvent('window')
    await clickMenu(app, 'app.settings')
    const settings = await settingsPromise

    // Sound opens first.
    await expect(settings.getByRole('tab', { name: 'Sound' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await settings.getByLabel('Background Music').uncheck()
    await settings.getByRole('button', { name: /^Retro Arcade/ }).click()
    await expect(settings.getByRole('button', { name: /^Retro Arcade/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    // Game: timers step by 5, the Display switch, starting teams and a name.
    await settings.getByRole('tab', { name: 'Game' }).click()
    await expect(settings.getByText('Question timer: 15 s')).toBeVisible()
    await settings.getByRole('button', { name: 'Question timer: 15 s +' }).click()
    await expect(settings.getByText('Question timer: 20 s')).toBeVisible()
    await expect(settings.getByText('Final Openpardy timer: 30 s')).toBeVisible()
    await settings.getByRole('button', { name: 'Final Openpardy timer: 30 s +' }).click()
    await expect(settings.getByText('Final Openpardy timer: 35 s')).toBeVisible()
    await settings.getByLabel('Animate the Display').uncheck()
    await settings.getByRole('button', { name: 'Starting teams: 3 −' }).click()
    await expect(settings.getByLabel('Team 3 name')).toBeHidden()
    const name = settings.getByLabel('Team 1 name')
    await name.fill('  Cats  ')
    await name.press('Enter')
    await expect(name).toHaveValue('Cats')
    await settings.close()

    // The toolbar's Sound menu shows the same settings.
    await control.getByRole('button', { name: /^Play/ }).click()
    await control.getByRole('dialog').getByRole('button', { name: 'Classic Game 1' }).click()
    await expect(control.locator('[data-phase="setup"]')).toBeAttached()
    await control.getByRole('button', { name: 'Music: Off' }).click()
    await expect(control.getByRole('switch', { name: 'Background Music' })).not.toBeChecked()
    await expect(control.getByRole('switch', { name: 'Sound Effects' })).toBeChecked()
    await expect(control.getByRole('button', { name: /^Retro Arcade/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Picking a track there turns the music back on.
    await control.getByRole('button', { name: /^Lounge Keys/ }).click()
    await expect(control.getByRole('button', { name: 'Music: Lounge Keys' })).toBeVisible()
    await control.keyboard.press('Escape')
    // The new game used the starting-team settings.
    const names = control.getByLabel('Team name')
    await expect(names).toHaveCount(2)
    await expect(names.first()).toHaveValue('Cats')
  } finally {
    await app.close()
  }

  // Everything is still there after a restart.
  app = await launchApp(userData)
  try {
    const control = await app.firstWindow()
    await expect(control.getByRole('button', { name: /^Play/ })).toBeVisible()
    const settingsPromise = app.waitForEvent('window')
    await clickMenu(app, 'app.settings')
    const settings = await settingsPromise
    await expect(settings.getByLabel('Background Music')).toBeChecked()
    await expect(settings.getByRole('button', { name: /^Lounge Keys/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await settings.getByRole('tab', { name: 'Game' }).click()
    await expect(settings.getByText('Question timer: 20 s')).toBeVisible()
    await expect(settings.getByText('Final Openpardy timer: 35 s')).toBeVisible()
    await expect(settings.getByText('Starting teams: 2')).toBeVisible()
    await expect(settings.getByLabel('Animate the Display')).not.toBeChecked()
    await expect(settings.getByLabel('Team 1 name')).toHaveValue('Cats')
  } finally {
    await app.close()
  }
})
