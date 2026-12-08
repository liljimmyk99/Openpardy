// Board file names and bytes for saving and opening (Macpardy `FileManagerService` and the
// `FileDocument` types). The save and open dialogs that use these come with the menus (#8).

import { readFile } from 'node:fs/promises'
import type { OpenpardyBoard } from '../../core/model/board'
import { readGame, PACKAGE_EXTENSION, writeJsonBoard, writePackage } from './BoardPackage'

export const DEFAULT_GAME_FILE_BASE = 'openpardy-game'

function sanitizedFileName(title: string, extension: string): string {
  const cleaned = title
    .trim()
    .replaceAll('/', '-')
    .replaceAll('\\', '-')
    .replaceAll('.', '-')
    .replaceAll(' ', '-')
  return `${cleaned === '' ? DEFAULT_GAME_FILE_BASE : cleaned}.${extension}`
}

/** `My Game` → `My-Game.openpardy`. */
export function defaultFilename(title: string): string {
  return sanitizedFileName(title, PACKAGE_EXTENSION)
}

/** File name for a board saved as plain JSON (boards without pictures, e.g. from CSV). */
export function defaultJsonFilename(title: string): string {
  return sanitizedFileName(title, 'json')
}

/** The bytes to save: a `.json` board when the path ends in `.json`, otherwise a package. */
export function encodeBoardsForPath(
  filePath: string,
  boards: readonly OpenpardyBoard[],
  title?: string,
): Uint8Array {
  return filePath.toLowerCase().endsWith('.json')
    ? writeJsonBoard(boards, title)
    : writePackage(boards, title)
}

/** Reads a package or plain JSON board from disk. */
export async function readBoardsFile(filePath: string): Promise<readonly OpenpardyBoard[]> {
  return readGame(await readFile(filePath)).boards
}
