import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { closeEditorWindow, skipWalkthrough, stubOpenDialog, stubSaveDialog } from './flows'
import { launchApp } from './launch'

/** A 1×1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

const outputFolder = () => mkdtempSync(path.join(tmpdir(), 'openpardy-e2e-files-'))

async function openNewBoard(app: ElectronApplication, control: Page): Promise<Page> {
  await control.getByRole('button', { name: /^New Board/ }).click()
  const editorPromise = app.waitForEvent('window')
  await control.getByRole('button', { name: /Open Editor/ }).click()
  const editor = await editorPromise
  await expect(editor.getByRole('textbox', { name: 'Game title' })).toBeVisible()
  return editor
}

test('builds a new board, undoes an edit, saves it and plays it', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    const editor = await openNewBoard(app, control)

    // Every field starts with default text.
    await expect(editor.getByRole('status')).toHaveText(/138 fields still have default text/)
    await editor.getByRole('textbox', { name: 'Game title' }).fill('E2E Night')
    await expect(editor.getByRole('status')).toHaveText(/137 fields/)

    // Edit a clue, then undo and redo it.
    await editor.getByRole('button', { name: /^Category 1 question for \$200/ }).click()
    const clue = editor.getByRole('textbox', { name: 'Question clue for $200' })
    await clue.fill('A brand new clue')
    // Tab moves from the clue to the response.
    await clue.press('Tab')
    await expect(editor.getByRole('textbox', { name: 'Answer response for $200' })).toBeFocused()
    await editor.getByRole('button', { name: 'Done' }).click()
    await editor.getByRole('button', { name: 'Undo Edit Clue' }).click()
    await expect(editor.getByRole('status')).toHaveText(/137 fields/)
    await editor.getByRole('button', { name: 'Redo Edit Clue' }).click()
    await expect(editor.getByRole('status')).toHaveText(/136 fields/)

    // Add a picture to the same clue.
    const picture = path.join(outputFolder(), 'dot.png')
    writeFileSync(picture, PNG)
    await stubOpenDialog(app, picture)
    await editor.getByRole('button', { name: /^Category 1 question for \$200/ }).click()
    await editor.getByRole('button', { name: 'Add Image…' }).click()
    await expect(editor.getByRole('img', { name: 'Question image preview' })).toBeVisible()
    await expect(editor.getByRole('button', { name: 'Replace…' })).toBeVisible()
    await editor.getByRole('button', { name: 'Done' }).click()

    // ⌘Z / Ctrl+Z in a field undoes the editor's step, not just the field's typing.
    const title = editor.getByRole('textbox', { name: 'Game title' })
    await title.fill('E2E Night!')
    await title.press('ControlOrMeta+z')
    await expect(title).toHaveValue('E2E Night')

    // Final round fields.
    await editor
      .getByRole('button', { name: /Final Openpardy$/ })
      .first()
      .click()
    await editor.getByRole('textbox', { name: 'Final Openpardy Category' }).fill('Rivers')

    // Save: the unfilled warning, then the package, then Play Now.
    const file = path.join(outputFolder(), 'E2E-Night.openpardy')
    await stubSaveDialog(app, file)
    await editor.getByRole('button', { name: 'Save Game' }).click()
    const warning = editor.getByRole('dialog', { name: 'Some fields still have default text' })
    await expect(warning).toContainText('135 fields still have default text')
    await warning.getByRole('button', { name: 'Save Anyway' }).click()
    const saved = editor.getByRole('dialog', { name: 'Board saved' })
    await expect(saved).toBeVisible()
    const bytes = readFileSync(file)
    expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK')
    expect(bytes.toString('latin1')).toContain('images/')

    const closed = editor.waitForEvent('close')
    await saved.getByRole('button', { name: 'Play Now' }).click()
    await closed
    await expect(control.locator('[data-phase="setup"]')).toBeAttached()
  } finally {
    await app.close()
  }
})

test('edits a built-in copy and asks before closing with unsaved changes', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await control.getByRole('button', { name: /^Edit Board/ }).click()
    const editorPromise = app.waitForEvent('window')
    await control
      .getByRole('dialog', { name: 'Choose a game to edit' })
      .getByRole('button', { name: 'Classic Game 1' })
      .click()
    const editor = await editorPromise
    const title = editor.getByRole('textbox', { name: 'Game title' })
    await expect(title).toHaveValue('Classic Game 1')

    // Unchanged: closing doesn't ask. Changed: it does.
    await title.fill('Classic Game 1 (mine)')
    await closeEditorWindow(app)
    const prompt = editor.getByRole('dialog', { name: 'Save changes to “Classic Game 1 (mine)”?' })
    await expect(prompt).toBeVisible()
    await prompt.getByRole('button', { name: 'Cancel' }).click()
    await expect(prompt).toBeHidden()

    // Save… with a cancelled panel keeps the editor open.
    await stubSaveDialog(app, undefined)
    await closeEditorWindow(app)
    await prompt.getByRole('button', { name: 'Save…' }).click()
    await expect(prompt).toBeHidden()
    await expect(title).toBeVisible()

    // Undoing back to the saved text clears the unsaved state, so closing doesn't ask.
    await editor.getByRole('button', { name: 'Undo Edit Title' }).click()
    await expect(title).toHaveValue('Classic Game 1')
    await title.fill('Changed again')
    await closeEditorWindow(app)
    const closed = editor.waitForEvent('close')
    await editor.getByRole('button', { name: 'Don’t Save' }).click()
    await closed
  } finally {
    await app.close()
  }
})

test('saves an edited built-in as JSON named after the copy', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await control.getByRole('button', { name: /^Edit Board/ }).click()
    const editorPromise = app.waitForEvent('window')
    await control.getByRole('dialog').getByRole('button', { name: 'Classic Game 1' }).click()
    const editor = await editorPromise

    const file = path.join(outputFolder(), 'Classic Game 1 copy.json')
    await stubSaveDialog(app, file)
    // ⌘S / Ctrl+S works from inside a text field.
    await editor.getByRole('textbox', { name: 'Game title' }).press('ControlOrMeta+s')
    const saved = editor.getByRole('dialog', { name: 'Board saved' })
    await expect(saved).toBeVisible()
    const json = JSON.parse(readFileSync(file, 'utf8')) as { title: string; boards: unknown[] }
    expect(json.title).toBe('Classic Game 1')
    expect(json.boards).toHaveLength(3)

    const closed = editor.waitForEvent('close')
    await saved.getByRole('button', { name: 'Not Now' }).click()
    await closed
  } finally {
    await app.close()
  }
})

test('imports a game from the CSV template', async () => {
  const app = await launchApp()
  try {
    const control = await app.firstWindow()
    await skipWalkthrough(control)
    await control.getByRole('button', { name: /^New Board/ }).click()
    const dialog = control.getByRole('dialog', { name: 'New Game' })
    // Esc cancels the dialog.
    await control.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await control.getByRole('button', { name: /^New Board/ }).click()

    // A CSV with problems lists them and imports nothing.
    const folder = outputFolder()
    const bad = path.join(folder, 'bad.csv')
    writeFileSync(bad, 'round,category\nsingle,Rivers\n')
    await stubOpenDialog(app, bad)
    await dialog.getByRole('button', { name: /Upload SpreadSheet/ }).click()
    await expect(dialog).toContainText('Nothing was imported')

    // The template imports, with a warning that it still has the template's text.
    const template = path.join(folder, 'openpardy-template.csv')
    await stubSaveDialog(app, template)
    await dialog.getByRole('button', { name: /Download Template/ }).click()
    await expect(dialog).toContainText('Template saved as openpardy-template.csv.')
    expect(existsSync(template)).toBe(true)

    await stubOpenDialog(app, template)
    await dialog.getByRole('button', { name: /Upload SpreadSheet/ }).click()
    await expect(dialog).toContainText('Some cells still have default text')
    await dialog.getByRole('button', { name: 'Play Anyway' }).click()
    await expect(dialog).toContainText('“openpardy-template” is ready: 61 clues.')

    const board = path.join(folder, 'openpardy-template.json')
    await stubSaveDialog(app, board)
    await dialog.getByRole('button', { name: /Save and Play/ }).click()
    await expect(control.locator('[data-phase="setup"]')).toBeAttached()
    expect(existsSync(board)).toBe(true)
  } finally {
    await app.close()
  }
})

test('quitting with unsaved edits asks first', async () => {
  const app = await launchApp()
  const control = await app.firstWindow()
  await skipWalkthrough(control)
  await control.getByRole('button', { name: /^Edit Board/ }).click()
  const editorPromise = app.waitForEvent('window')
  await control.getByRole('dialog').getByRole('button', { name: 'Classic Game 1' }).click()
  const editor = await editorPromise
  await editor.getByRole('textbox', { name: 'Game title' }).fill('Quiz')

  const quit = () =>
    app.evaluate(({ app: electronApp }) => {
      electronApp.quit()
    })
  await quit()
  const prompt = editor.getByRole('dialog', { name: 'Save changes to “Quiz”?' })
  await expect(prompt).toBeVisible()
  await prompt.getByRole('button', { name: 'Cancel' }).click()
  await expect(control.getByRole('button', { name: /^Edit Board/ })).toBeVisible()

  const exited = new Promise<void>((resolve) => {
    app.process().once('exit', () => {
      resolve()
    })
  })
  await quit()
  await prompt.getByRole('button', { name: 'Don’t Save' }).click()
  await exited
})
