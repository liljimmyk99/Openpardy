import { expect, test } from '@playwright/test'
import { playBuiltInGame, skipWalkthrough } from './flows'
import { freshUserData, launchApp } from './launch'

test('resumes the game in progress after the app is killed', async () => {
  const userData = freshUserData()

  const first = await launchApp(userData)
  const control = await first.firstWindow()
  await skipWalkthrough(control)
  await playBuiltInGame(control)
  await control.getByRole('button', { name: /Start Game/ }).click()
  await control.getByRole('button', { name: 'Animal Kingdom, $200' }).click()
  await control.getByRole('button', { name: 'Correct (+200)' }).first().click()
  await expect(control.getByText('$200').first()).toBeVisible()
  // Give the auto-save its debounce, then kill main without a clean quit.
  await control.waitForTimeout(1_500)
  first.process().kill('SIGKILL')

  const second = await launchApp(userData)
  try {
    const relaunched = await second.firstWindow()
    // The walkthrough was seen, so the launch screen shows the banner straight away.
    const banner = relaunched.getByRole('region', { name: 'Game in progress' })
    await expect(banner).toBeVisible()
    await expect(banner).toContainText('Round 1 of 3')
    await banner.getByRole('button', { name: 'Resume' }).click()
    await expect(relaunched.locator('[data-phase]')).toBeAttached()
    await expect(relaunched.getByText('$200').first()).toBeVisible()
  } finally {
    await second.close()
  }
})
