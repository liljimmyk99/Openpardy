// The application menus (issue #8): Game items follow the phase, File ▸ Import Board… and Open
// Recent go through the Play / Edit question, and Help ▸ Keyboard Shortcuts opens its window.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import {
  clickMenu,
  expectMenuEnabled,
  menuItem,
  playBuiltInGame,
  skipWalkthrough,
  stubOpenDialog,
} from './flows'
import { launchApp } from './launch'

const GAME_ITEMS = [
  'game.returnToBoard',
  'game.nextRound',
  'game.finalOpenpardy',
  'game.revealAnswer',
  'game.toggleTimer',
  'game.resetTimer',
  'game.timerMinus5',
  'game.timerPlus5',
  'game.buzzers',
  'game.joinScreen',
]

/** A copy of a built-in board in its own folder, so a test can delete it. */
function boardCopy(): string {
  const folder = mkdtempSync(path.join(tmpdir(), 'openpardy-board-'))
  const file = path.join(folder, 'Menu Night.json')
  copyFileSync(path.join(__dirname, '../../resources/games/classic-game-1.json'), file)
  return file
}

test('Game menu items enable and disable with the phase', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)

    // Launch screen: only Show Display; Show Walkthrough is offered.
    for (const id of GAME_ITEMS) await expectMenuEnabled(app, id, false)
    await expectMenuEnabled(app, 'game.showDisplay', true)
    await expectMenuEnabled(app, 'help.showWalkthrough', true)
    await expectMenuEnabled(app, 'help.showLogs', false)

    await playBuiltInGame(control)
    await expectMenuEnabled(app, 'help.showWalkthrough', false)
    await control.getByRole('button', { name: /Start Game/ }).click()
    await expect(control.locator('[data-phase="board"]')).toBeAttached()

    // Board: round navigation only. Buzzers are off in tests.
    await expectMenuEnabled(app, 'game.nextRound', true)
    await expectMenuEnabled(app, 'game.finalOpenpardy', true)
    await expectMenuEnabled(app, 'game.revealAnswer', false)
    await expectMenuEnabled(app, 'game.toggleTimer', false)
    await expectMenuEnabled(app, 'game.buzzers', false)

    // Question: reveal, timer and return; the timer item names what it will do.
    await control.getByRole('button', { name: 'Animal Kingdom, $200' }).click()
    await expect(control.locator('[data-phase="question"]')).toBeAttached()
    await expectMenuEnabled(app, 'game.revealAnswer', true)
    await expectMenuEnabled(app, 'game.nextRound', false)
    await expect
      .poll(async () => (await menuItem(app, 'game.toggleTimer'))?.label)
      .toMatch(/Timer$/)
    const before = (await menuItem(app, 'game.toggleTimer'))?.label
    await clickMenu(app, 'game.toggleTimer')
    await expect.poll(async () => (await menuItem(app, 'game.toggleTimer'))?.label).not.toBe(before)

    // The menu acts on the game: Reveal Answer, then Return to Board.
    await clickMenu(app, 'game.revealAnswer')
    await expect(control.locator('[data-phase="answer"]')).toBeAttached()
    await expectMenuEnabled(app, 'game.revealAnswer', false)
    await clickMenu(app, 'game.returnToBoard')
    await expect(control.locator('[data-phase="board"]')).toBeAttached()

    // Show Display works from the menu and the Window menu lists it (macOS lists windows itself).
    const displayPromise = app.waitForEvent('window')
    await clickMenu(app, 'game.showDisplay')
    await displayPromise
    if (process.platform !== 'darwin') {
      await expect.poll(async () => (await menuItem(app, 'window.focus.1'))?.label).toBe('Display')
    }
  } finally {
    await app.close()
  }
})

test('Import Board… asks Play or Edit, Open Recent lists it, a missing file is dropped', async () => {
  const board = boardCopy()
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await expectMenuEnabled(app, 'file.noRecentBoards', false)

    // Import ▸ Play starts the game and adds the board to Open Recent.
    await stubOpenDialog(app, board)
    await clickMenu(app, 'file.importBoard')
    const choose = control.getByRole('dialog', { name: 'What would you like to do?' })
    await expect(choose).toContainText('Menu Night.json')
    await choose.getByRole('button', { name: 'Play' }).click()
    await expect(control.locator('[data-phase="setup"]')).toBeAttached()
    await expect
      .poll(async () => (await menuItem(app, 'file.recent.0'))?.label)
      .toBe('Menu Night.json')

    // Opening it again mid-game asks before ending the game; Cancel keeps it.
    await clickMenu(app, 'file.recent.0')
    await control
      .getByRole('dialog', { name: 'What would you like to do?' })
      .getByRole('button', { name: 'Play' })
      .click()
    const replace = control.getByRole('dialog', {
      name: 'End the current game and open this board?',
    })
    await expect(replace).toBeVisible()
    await replace.getByRole('button', { name: 'Cancel' }).click()
    await expect(control.locator('[data-phase="setup"]')).toBeAttached()

    // A board that has gone missing shows the load error and leaves Open Recent.
    rmSync(board)
    await clickMenu(app, 'file.recent.0')
    await control
      .getByRole('dialog', { name: 'What would you like to do?' })
      .getByRole('button', { name: 'Play' })
      .click()
    await expect(control.getByRole('dialog')).toContainText('Menu Night.json')
    await control.getByRole('button', { name: 'OK' }).click()
    await expectMenuEnabled(app, 'file.noRecentBoards', false)

    // Clear Menu empties the list.
    await stubOpenDialog(app, boardCopy())
    await clickMenu(app, 'file.importBoard')
    await control
      .getByRole('dialog', { name: 'What would you like to do?' })
      .getByRole('button', { name: 'Edit' })
      .click()
    await expect
      .poll(async () => (await menuItem(app, 'file.recent.0'))?.label)
      .toBe('Menu Night.json')
    await clickMenu(app, 'file.clearRecents')
    await expectMenuEnabled(app, 'file.noRecentBoards', false)
  } finally {
    await app.close()
  }
})

test('Help ▸ Keyboard Shortcuts lists the catalog by area', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    const windowPromise = app.waitForEvent('window')
    await clickMenu(app, 'help.keyboardShortcuts')
    const shortcuts = await windowPromise
    await expect(shortcuts.getByRole('heading', { name: 'Game' })).toBeVisible()
    await expect(shortcuts.getByRole('heading', { name: 'Board Editor' })).toBeVisible()
    const reveal = shortcuts.locator('[data-shortcut="revealAnswer"]')
    await expect(reveal).toContainText('Reveal Answer')
    await expect(reveal).toContainText(process.platform === 'darwin' ? '⌘R' : 'Ctrl+R')

    // The game toolbar's Shortcuts button opens it too.
    await shortcuts.close()
    await playBuiltInGame(control)
    const again = app.waitForEvent('window')
    await control.getByRole('button', { name: /Shortcuts/ }).click()
    await again
  } finally {
    await app.close()
  }
})
