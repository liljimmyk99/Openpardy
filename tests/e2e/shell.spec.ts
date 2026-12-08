import { expect, test } from '@playwright/test'
import { launchApp } from './launch'

type Api = {
  app: {
    send(intent: unknown): void
    subscribe(
      listener: (view: { hasSelectedGame: boolean; game: { phase: string } }) => void,
    ): () => void
  }
}

test('Control and Display share one game state from main', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await expect(control.getByRole('heading', { name: 'OPENPARDY!', exact: true })).toBeVisible()

    // Show Display opens the second window on its waiting screen.
    const displayPromise = app.waitForEvent('window')
    await control.evaluate(() => {
      ;(globalThis as unknown as { openpardy: Api }).openpardy.app.send({ type: 'showDisplay' })
    })
    const display = await displayPromise
    expect(display.url()).toMatch(/#\/display$/)
    await expect(display.getByText('Waiting for the host to start a game…')).toBeVisible()

    // An intent from Control changes the state both windows get.
    await control.evaluate(() => {
      ;(globalThis as unknown as { openpardy: Api }).openpardy.app.send({
        type: 'playBuiltIn',
        gameId: 'classic-game-1.json',
      })
    })
    await expect(control.locator('[data-phase="setup"]')).toBeAttached()
    await expect(display.getByText('Waiting for the host to start a game…')).toBeHidden()

    // Invalid intents are dropped.
    await control.evaluate(() => {
      ;(globalThis as unknown as { openpardy: Api }).openpardy.app.send({ type: 'nope' })
    })
    await control.evaluate(() => {
      ;(globalThis as unknown as { openpardy: Api }).openpardy.app.send({ type: 'startGame' })
    })
    await expect(control.locator('[data-phase="board"]')).toBeAttached()
  } finally {
    await app.close()
  }
})
