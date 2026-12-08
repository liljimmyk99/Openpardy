// The games that ship with the app (`resources/games/*.json`; Macpardy `BundledGameLibrary`).
// They are plain board files in the same format as user boards and go through the board
// loader, so they get the same parsing and validation. Nothing here writes to the app's
// resources: editing a built-in game works on a copy.

import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { makeBoards, trimmedTitle, type BoardDraft } from '../../core/board/boardDraft'
import type { OpenpardyBoard } from '../../core/model/board'
import { AppLogger } from '../logging/AppLogger'
import { loadBoardDraft, type LoadDeps } from './BoardLoader'

/** A game shipped with the app, listed by its title. */
export interface BundledGame {
  /** The file name, e.g. `classic-game-1.json`. */
  readonly id: string
  readonly title: string
}

const titleOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/**
 * Every game in `directory` that loads, sorted by title. A file that doesn't load is logged
 * and left out; a missing directory lists nothing.
 */
export async function listBundledGames(
  directory: string | undefined,
  deps: LoadDeps,
): Promise<BundledGame[]> {
  if (directory === undefined) return []
  let files: string[]
  try {
    files = await readdir(directory)
  } catch {
    return []
  }
  const games: BundledGame[] = []
  for (const file of files.filter((name) => path.extname(name).toLowerCase() === '.json')) {
    try {
      const draft = loadBoardDraft(await readFile(path.join(directory, file)), file, deps)
      games.push({ id: file, title: trimmedTitle(draft) })
    } catch (error) {
      AppLogger.database.error(
        `Skipping built-in game ${file}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }
  return games.sort((a, b) => titleOrder.compare(a.title, b.title))
}

/** The game as an editor draft. @throws BoardLoadError, or a file error. */
export async function bundledGameDraft(
  game: BundledGame,
  directory: string,
  deps: LoadDeps,
): Promise<BoardDraft> {
  return loadBoardDraft(await readFile(path.join(directory, path.basename(game.id))), game.id, deps)
}

/** The game's boards, ready to play. */
export async function bundledGameBoards(
  game: BundledGame,
  directory: string,
  deps: LoadDeps,
): Promise<OpenpardyBoard[]> {
  return makeBoards(await bundledGameDraft(game, directory, deps), deps)
}

/** The suggested file name when a built-in is saved after editing: `Classic Game 1 copy.json`. */
export function bundledCopyFilename(title: string): string {
  const cleaned = title.trim().replaceAll('/', '-').replaceAll(':', '-')
  return `${cleaned === '' ? 'openpardy-game' : cleaned} copy.json`
}
