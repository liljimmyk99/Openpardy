import { expect, test } from '@playwright/test'
import { playBuiltInGame, skipWalkthrough } from './flows'
import { launchApp } from './launch'

test('plays a game from the launch screen to Complete Game across both windows', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await expect(control.getByRole('heading', { name: 'OPENPARDY!', exact: true })).toBeVisible()

    await playBuiltInGame(control)

    // Show Display: the Display mirrors the game from here on.
    const displayPromise = app.waitForEvent('window')
    await control.getByRole('button', { name: /Show Display/ }).click()
    const display = await displayPromise
    await expect(display.locator('[data-phase="setup"]')).toBeAttached()
    await expect(display.getByText('Openpardy!')).toBeVisible()

    // Setup: rename a team, then start.
    const name = control.getByRole('textbox', { name: 'Team name' }).first()
    await name.fill('Owls')
    await name.press('Enter')
    await expect(display.locator('[data-team="Owls"]')).toBeVisible()
    await control.getByRole('button', { name: /Start Game/ }).click()
    await expect(control.locator('[data-phase="board"]')).toBeAttached()
    await expect(display.locator('[data-phase="board"]')).toBeAttached()

    // Hovering a tile highlights it on the Display too.
    const tile = control.getByRole('button', { name: 'Animal Kingdom, $200' })
    await tile.hover()
    await expect(display.locator('[data-highlighted]')).toHaveCount(1)

    // Open the clue; the Display shows it, then the answer once revealed.
    await tile.click()
    await expect(control.locator('[data-phase="question"]')).toBeAttached()
    await expect(display.locator('[data-phase="question"]')).toBeAttached()
    await expect(display.getByRole('timer')).toBeVisible()
    await control.getByRole('button', { name: 'Reveal Answer' }).click()
    await expect(display.locator('[data-phase="answer"]')).toBeAttached()

    // Score it: Correct for the first team, shown on both windows.
    await control.getByRole('button', { name: 'Correct (+200)' }).first().click()
    await expect(display.locator('[data-team="Owls"]')).toContainText('200')
    await control.getByRole('button', { name: /Return to Board/ }).click()
    await expect(control.getByRole('button', { name: 'Animal Kingdom, $200' })).toHaveCount(0)

    // Next Round, then Final Openpardy.
    await control.getByRole('button', { name: /Next Round/ }).click()
    await expect(control.getByRole('button', { name: 'Space, $400' })).toBeVisible()
    await control.getByRole('button', { name: /Final Openpardy/ }).click()
    await expect(control.locator('[data-phase="finalOpenpardyCategory"]')).toBeAttached()
    await expect(display.getByText('FINAL OPENPARDY')).toBeVisible()

    // Only Owls (the one team above $0) can wager; the store clamps to its score.
    const wager = control.getByRole('textbox', { name: 'Wager amount' })
    await expect(wager).toHaveCount(1)
    await wager.fill('500')
    await control.getByRole('button', { name: 'Reveal Question' }).click()
    await expect(control.locator('[data-phase="finalOpenpardyQuestion"]')).toBeAttached()
    await expect(display.getByRole('timer')).toBeVisible()

    await control.getByRole('button', { name: 'Reveal Answer' }).click()
    await expect(control.locator('[data-phase="finalOpenpardyAnswer"]')).toBeAttached()
    await control.getByRole('button', { name: 'Correct (+200)' }).click()
    await expect(display.locator('[data-team="Owls"]')).toContainText('400')

    // Complete Game: Control back to launch, Display back to waiting.
    await control.getByRole('button', { name: 'Complete Game' }).click()
    await expect(control.getByRole('heading', { name: 'OPENPARDY!', exact: true })).toBeVisible()
    await expect(display.getByText('Waiting for the host to start a game…')).toBeVisible()
    await expect(control.getByRole('region', { name: 'Game in progress' })).toHaveCount(0)
  } finally {
    await app.close()
  }
})
