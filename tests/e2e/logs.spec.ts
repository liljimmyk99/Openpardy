// The Logs window and Export Logs… (issue #9): Help ▸ Show Logs opens it, lines arrive live,
// the export holds system info and this run's log, and never a clue or a response.
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { unzipSync } from 'fflate'
import { clickMenu, playBuiltInGame, skipWalkthrough, stubSaveDialog } from './flows'
import { freshUserData, launchApp } from './launch'

test('Show Logs follows the game live and exports a zip without clue text', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await playBuiltInGame(control)
    await control.getByRole('button', { name: /Start Game/ }).click()
    await control.getByRole('button', { name: 'Animal Kingdom, $200' }).click()
    await control.getByRole('button', { name: 'Reveal Answer' }).click()

    const logsPromise = app.waitForEvent('window')
    await clickMenu(app, 'help.showLogs')
    const logs = await logsPromise
    const list = logs.getByRole('log')
    await expect(list).toContainText('launched on')

    // Debug lines (the verbose log) show once the level is lowered.
    await expect(list).not.toContainText('tap: ')
    await logs.getByRole('combobox', { name: 'Minimum Level' }).selectOption('debug')
    await expect(list).toContainText('tap: ')

    // A line logged now arrives without reopening the window.
    await control.getByRole('button', { name: /Return to Board/ }).click()
    await expect(list).toContainText('tap: Control › Toolbar › Return to board')

    // Search narrows the list; the subtitle counts what's shown.
    await logs.getByRole('searchbox').fill('launched on')
    await expect(list.locator('[data-level]')).toHaveCount(1)
    await expect(logs.getByText(/^1 of \d+ lines$/)).toBeVisible()

    const folder = mkdtempSync(path.join(tmpdir(), 'openpardy-logs-export-'))
    const zipPath = path.join(folder, 'export.zip')
    await stubSaveDialog(app, zipPath)
    await logs.getByRole('button', { name: /Export Logs/ }).click()
    await expect.poll(() => existsSync(zipPath)).toBe(true)

    const files = unzipSync(readFileSync(zipPath))
    const names = Object.keys(files)
    expect(names).toContain('system-info.txt')
    expect(names.some((name) => /^logs\/openpardy-\d{8}T\d{6}Z\.log$/.test(name))).toBe(true)
    expect(names.some((name) => /^raw\/openpardy-\d{8}T\d{6}Z\.jsonl$/.test(name))).toBe(true)
    const everything = Object.values(files)
      .map((bytes) => new TextDecoder().decode(bytes))
      .join('\n')
    expect(everything).toContain('Openpardy log export')
    expect(everything).not.toContain('largest land animal')
    expect(everything).not.toContain('elephant')
  } finally {
    await app.close()
  }
})

test('an earlier launch is kept on disk and listed in the Run picker', async () => {
  const userData = freshUserData()
  const first = await launchApp(userData)
  await skipWalkthrough(await first.firstWindow())
  await first.close()
  // Run files are named by the launch second.
  await new Promise((resolve) => setTimeout(resolve, 1100))

  const app = await launchApp(userData)
  try {
    await app.firstWindow()
    const logsPromise = app.waitForEvent('window')
    await clickMenu(app, 'help.showLogs')
    const logs = await logsPromise
    const run = logs.getByRole('combobox', { name: 'Run' })
    await expect(run.locator('option')).toHaveCount(2)
    await run.selectOption({ index: 1 })
    await logs.getByRole('combobox', { name: 'Minimum Level' }).selectOption('debug')
    const list = logs.getByRole('log')
    await expect(list).toContainText('tap: Walkthrough › welcome › Skip')
    await expect(list).toContainText('Openpardy quitting')
    await expect(list).not.toContainText('nav: logs window opened')
  } finally {
    await app.close()
  }
})
