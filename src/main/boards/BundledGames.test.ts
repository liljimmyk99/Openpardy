// Ported from Macpardy BundledGameLibraryTests (the edit-session case comes with the editor).
import { copyFile, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { hasImages } from '../../core/board/boardDraft'
import { makeTestDeps } from '../../core/game/testing'
import { GameStore } from '../../core/game/gameStore'
import { decodeSnapshot, encodeSnapshot } from '../../core/model/snapshotCodec'
import { deps } from '../testing/boards'
import {
  bundledCopyFilename,
  bundledGameBoards,
  bundledGameDraft,
  listBundledGames,
} from './BundledGames'

const directory = path.join(__dirname, '../../../resources/games')
const temps: string[] = []
const tempDir = async (): Promise<string> => {
  const dir = await mkdtemp(path.join(tmpdir(), 'openpardy-games-'))
  temps.push(dir)
  return dir
}
afterEach(async () => {
  await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('BundledGames', () => {
  it('ships games with the app', async () => {
    const games = await listBundledGames(directory, deps())
    expect(games.length).toBeGreaterThanOrEqual(2)
    expect(games.length).toBeLessThanOrEqual(3)
  })

  it('loads every bundled game with its title', async () => {
    const games = await listBundledGames(directory, deps())
    const files = (await readdir(directory)).filter((file) => file.endsWith('.json'))
    // A file that fails to load is dropped from the list, so compare counts.
    expect(games).toHaveLength(files.length)
    for (const game of games) expect(game.title, game.id).not.toBe('')
    expect(new Set(games.map((game) => game.title)).size).toBe(games.length)
    expect(games.map((game) => game.title)).toEqual([
      'Classic Game 1',
      'Classic Game 2',
      'Classic Game 3',
    ])
  })

  it('makes every bundled game valid and playable', async () => {
    for (const game of await listBundledGames(directory, deps())) {
      // The loader enforces the 6x5 shape of both rounds and the single final clue.
      const draft = await bundledGameDraft(game, directory, deps())
      expect(hasImages(draft), game.id).toBe(false)
      const boards = await bundledGameBoards(game, directory, deps())
      expect(
        boards.map((board) => board.round),
        game.id,
      ).toEqual(['openpardy', 'doubleOpenpardy', 'finalOpenpardy'])
      const dailyDoubles = boards.map(
        (board) =>
          board.categories.flatMap((c) => c.questions).filter((q) => q.isDailyDouble).length,
      )
      expect(dailyDoubles, game.id).toEqual([1, 2, 0])
      for (const board of boards) {
        expect(board.title.trim(), game.id).not.toBe('')
        expect(board.title, game.id).not.toContain('Macpardy')
        for (const question of board.categories.flatMap((c) => c.questions)) {
          expect(question.clue, game.id).not.toBe('')
          expect(question.response, game.id).not.toBe('')
        }
      }
      expect(boards.at(-1)?.categories[0]?.questions, game.id).toHaveLength(1)
    }
  })

  it('lists nothing for a missing directory', async () => {
    expect(await listBundledGames(path.join(tmpdir(), 'openpardy-missing-games'), deps())).toEqual(
      [],
    )
    expect(await listBundledGames(undefined, deps())).toEqual([])
  })

  it('skips a broken file instead of listing it', async () => {
    const dir = await tempDir()
    await writeFile(path.join(dir, 'broken.json'), 'not json')
    const [good] = await listBundledGames(directory, deps())
    if (good === undefined) throw new Error('no bundled games')
    await copyFile(path.join(directory, good.id), path.join(dir, good.id))
    expect(await listBundledGames(dir, deps())).toEqual([good])
  })

  it('names an edited copy after the title', () => {
    expect(bundledCopyFilename('Classic Game 1')).toBe('Classic Game 1 copy.json')
    expect(bundledCopyFilename('A/B: C')).toBe('A-B- C copy.json')
    expect(bundledCopyFilename('  ')).toBe('openpardy-game copy.json')
  })

  /** A save holds the whole board, so a resumed built-in game doesn't need the bundled file. */
  it('resumes a saved built-in game without the bundled file', async () => {
    const [game] = await listBundledGames(directory, deps())
    if (game === undefined) throw new Error('no bundled games')
    const boards = await bundledGameBoards(game, directory, deps())
    const store = new GameStore(makeTestDeps())
    store.loadGame(boards)
    const snapshot = decodeSnapshot(encodeSnapshot(store.makeSnapshot()))

    // Resume against an empty library: the save alone must be enough.
    expect(await listBundledGames(await tempDir(), deps())).toEqual([])
    const resumed = GameStore.fromSnapshot(makeTestDeps(), snapshot)
    expect(resumed.makeSnapshot().game.rounds).toEqual(boards)
  })
})
