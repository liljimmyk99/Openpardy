// Board files written by Macpardy open in Openpardy, and what Openpardy writes back is
// byte-identical (PORTING.md §4.1). Uses the built-in games (written by Macpardy, with the
// round titles renamed) and any files
// exported from Macpardy into tests/fixtures/macpardy/.

import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BOARD_FILE_NAME, decodeGameJson, encodeBoardFileJson } from '../../core/board/boardFile'
import { defaultTextWarnings } from '../../core/csv/csvBoardImporter'
import { deps } from '../testing/boards'
import { loadBoardDraft } from './BoardLoader'
import { readGame, writePackage } from './BoardPackage'
import { extractEntry, readZipDirectory } from './zipArchive'

const root = path.join(__dirname, '../../..')
const gamesDirectory = path.join(root, 'resources/games')
const fixturesDirectory = path.join(root, 'tests/fixtures/macpardy')

async function filesIn(directory: string, extensions: readonly string[]): Promise<string[]> {
  try {
    return (await readdir(directory))
      .filter((name) => extensions.includes(path.extname(name).toLowerCase()))
      .map((name) => path.join(directory, name))
  } catch {
    return []
  }
}

const jsonFiles = [
  ...(await filesIn(gamesDirectory, ['.json'])),
  ...(await filesIn(fixturesDirectory, ['.json'])),
]
const packageFiles = await filesIn(fixturesDirectory, ['.macpardy', '.zip'])

describe('Macpardy board files', () => {
  it.each(jsonFiles.map((file) => [path.relative(root, file), file]))(
    '%s re-encodes byte for byte',
    async (_name, file) => {
      const text = await readFile(file, 'utf8')
      const game = decodeGameJson(text)
      expect(encodeBoardFileJson(game.boards, game.title)).toBe(text)
      expect(() => loadBoardDraft(Buffer.from(text), path.basename(file), deps())).not.toThrow()
    },
  )

  if (packageFiles.length === 0) {
    it.todo('a .macpardy package exported from Macpardy (add one to tests/fixtures/macpardy/)')
  }

  it.each(packageFiles.map((file) => [path.relative(root, file), file]))(
    '%s opens, keeps its images, and writes board.json back byte for byte',
    async (_name, file) => {
      const bytes = new Uint8Array(await readFile(file))
      const entries = readZipDirectory(bytes)
      const boardEntry = entries.get(BOARD_FILE_NAME)
      if (boardEntry === undefined) throw new Error('no board.json')
      const original = new TextDecoder().decode(extractEntry(bytes, boardEntry, 10 * 1024 * 1024))

      const game = readGame(bytes)
      // Every image the file references was found.
      for (const board of game.boards) {
        for (const question of board.categories.flatMap((category) => category.questions)) {
          if (question.image !== undefined)
            expect(question.image.data, question.image.path).toBeDefined()
        }
      }
      // Openpardy's package carries the same board.json (image paths are reassigned the same
      // way: from the question id, with the extension for the bytes).
      const rewritten = writePackage(game.boards, game.title)
      const rewrittenEntries = readZipDirectory(rewritten)
      const rewrittenBoard = rewrittenEntries.get(BOARD_FILE_NAME)
      if (rewrittenBoard === undefined) throw new Error('no board.json written')
      expect(
        new TextDecoder().decode(extractEntry(rewritten, rewrittenBoard, 10 * 1024 * 1024)),
      ).toBe(original)
      expect(readGame(rewritten)).toEqual(game)
    },
  )
})

describe('docs/csv-import-example.csv', () => {
  it('imports cleanly with no default-text warnings', async () => {
    const bytes = new Uint8Array(await readFile(path.join(root, 'docs/csv-import-example.csv')))
    const draft = loadBoardDraft(bytes, 'csv-import-example.csv', deps())
    expect(draft.title).toBe('csv-import-example')
    expect(defaultTextWarnings(bytes, deps().t)).toEqual([])
  })
})
