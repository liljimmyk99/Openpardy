// Board file names and bytes for saving and opening (Macpardy `FileManagerService` and the
// `FileDocument` types). The editor's save dialogs use them (registerEditorIpc).

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { OpenpardyBoard } from '../../core/model/board'
import type { EditorSaveFormat } from '../../shared/ipc'
import {
  readGame,
  PACKAGE_EXTENSION,
  PACKAGE_EXTENSIONS,
  writeJsonBoard,
  writePackage,
} from './BoardPackage'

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

/**
 * The chosen save path with the extension its format needs, so a package is never written under
 * a `.json` name (save panels don't always add the extension).
 */
export function pathForFormat(filePath: string, format: EditorSaveFormat): string {
  const extension = path.extname(filePath).slice(1).toLowerCase()
  if (format === 'json') return extension === 'json' ? filePath : `${filePath}.json`
  return PACKAGE_EXTENSIONS.includes(extension) ? filePath : `${filePath}.${PACKAGE_EXTENSION}`
}

/**
 * The name the save panel suggests. A built-in copy suggests `<Title> copy.json`; when it has
 * pictures and is saved as a package, the name keeps its base and takes the package extension.
 */
export function suggestedSaveName(
  title: string,
  format: EditorSaveFormat,
  suggested: string | undefined,
): string {
  if (suggested === undefined) {
    return format === 'json' ? defaultJsonFilename(title) : defaultFilename(title)
  }
  if (format === 'json') return suggested
  const extension = path.extname(suggested)
  return PACKAGE_EXTENSIONS.includes(extension.slice(1).toLowerCase())
    ? suggested
    : `${path.basename(suggested, extension)}.${PACKAGE_EXTENSION}`
}
