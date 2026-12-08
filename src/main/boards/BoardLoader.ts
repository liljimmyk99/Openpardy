// Loads a board file for "Edit game" and turns it into an editor draft (Macpardy
// `BoardLoader`). Picks the reader by file extension:
//
// - `.json`: a plain board
// - `.openpardy` / `.macpardy` / `.zip`: a board package with images
// - `.csv`: a CSV board
//
// Nothing is partly loaded: either the whole board fits the editor or a `BoardLoadError` says
// what's wrong and where.

import path from 'node:path'
import {
  boardDraftFromBoards,
  ShapeErrorException,
  type BoardDraft,
} from '../../core/board/boardDraft'
import { BoardFileDecodeError, decodeGameJson, type GameFile } from '../../core/board/boardFile'
import { BoardLoadError, type LoadError } from '../../core/board/boardLoadErrors'
import { CsvImportError, importCsvBoards } from '../../core/csv/csvBoardImporter'
import type { Translate } from '../../core/i18n/translator'
import type { IdGenerator } from '../../core/util/ids'
import { isZip, PACKAGE_EXTENSIONS, PackageError, readGame } from './BoardPackage'

export type FileKind = 'json' | 'package' | 'csv'

export function fileKind(fileExtension: string): FileKind | undefined {
  const lower = fileExtension.toLowerCase()
  if (lower === 'json') return 'json'
  if (lower === 'csv') return 'csv'
  if (PACKAGE_EXTENSIONS.includes(lower)) return 'package'
  return undefined
}

export interface LoadDeps {
  readonly t: Translate
  readonly newId: IdGenerator
}

/** `game.macpardy` → `{ extension: 'macpardy', title: 'game' }`. */
export function splitFileName(fileName: string): { extension: string; title: string } {
  const extension = path.extname(fileName)
  return {
    extension: extension.startsWith('.') ? extension.slice(1) : extension,
    title: path.basename(fileName, extension),
  }
}

const fail = (error: LoadError): never => {
  throw new BoardLoadError(error)
}

/**
 * The game in `bytes`, read from a file named `fileName`, without checking that it fits the
 * editor. Used to play a board directly. @throws BoardLoadError
 */
export function loadGame(
  bytes: Uint8Array,
  kind: FileKind,
  title: string,
  deps: LoadDeps,
): GameFile {
  switch (kind) {
    case 'csv':
      try {
        return { boards: importCsvBoards(bytes, title, deps), title }
      } catch (error) {
        if (error instanceof CsvImportError) return fail({ kind: 'csv', issues: error.issues })
        throw error
      }
    case 'json':
      try {
        return decodeGameJson(new TextDecoder().decode(bytes))
      } catch (error) {
        return fail(mapped(error, false))
      }
    case 'package':
      if (!isZip(bytes)) return fail({ kind: 'package', error: 'archiveUnreadable' })
      try {
        return readGame(bytes)
      } catch (error) {
        return fail(mapped(error, true))
      }
  }
}

/**
 * Loads `bytes` read from a file named `fileName`. The file name picks the reader and names
 * the game when the file doesn't (CSV files and boards saved before games had their own
 * title). @throws BoardLoadError
 */
export function loadBoardDraft(bytes: Uint8Array, fileName: string, deps: LoadDeps): BoardDraft {
  const { extension, title } = splitFileName(fileName)
  const kind = fileKind(extension)
  if (kind === undefined) return fail({ kind: 'unsupportedFileType', fileExtension: extension })

  const game = loadGame(bytes, kind, title, deps)
  try {
    return boardDraftFromBoards(game.boards, game.title, title)
  } catch (error) {
    if (error instanceof ShapeErrorException) return fail({ kind: 'shape', error: error.error })
    throw error
  }
}

function mapped(error: unknown, inPackage: boolean): LoadError {
  if (error instanceof PackageError) return { kind: 'package', error: error.error }
  if (error instanceof BoardFileDecodeError) {
    const { error: inner } = error
    return inner.kind === 'json'
      ? { kind: 'json', problem: inner.problem, inPackage }
      : { kind: 'newerFormat', version: inner.version }
  }
  return { kind: 'unreadable', detail: error instanceof Error ? error.message : String(error) }
}
