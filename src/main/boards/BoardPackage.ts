// Reads and writes board files (Macpardy `BoardPackage`).
//
// Package format (`.openpardy`, `.macpardy` or `.zip`), a zip archive containing:
//
//   board.json      { "formatVersion": 2, "title": "…", "boards": [Board] }
//   images/<file>   one file per question image, referenced from board.json
//
// A question references its image with `"image": { "path": "images/<file>" }`. A package with
// only `board.json` is valid. Plain `.json` boards (format 2 or legacy `Board[]`) open too.

import {
  assignImagePaths,
  BOARD_FILE_NAME,
  decodeGameJson,
  encodeBoardFileJson,
  isSafeImagePath,
  resolveImages,
  type GameFile,
} from '../../core/board/boardFile'
import { imageFileExtension } from '../../core/board/imageType'
import type { OpenpardyBoard } from '../../core/model/board'
import { AppLogger } from '../logging/AppLogger'
import { extractEntry, isZip, readZipDirectory, writeZip, ZipError } from './zipArchive'

/** The extension Openpardy writes (PORTING.md D4). */
export const PACKAGE_EXTENSION = 'openpardy'

/** Every package extension Openpardy reads. */
export const PACKAGE_EXTENSIONS: readonly string[] = ['openpardy', 'macpardy', 'zip']

/** Images bigger than this inside a package are treated as missing. */
export const MAX_IMAGE_ENTRY_BYTES = 25 * 1024 * 1024

/** `board.json` bigger than this is rejected. */
export const MAX_BOARD_ENTRY_BYTES = 10 * 1024 * 1024

export type PackageReadError = 'missingBoardFile' | 'archiveUnreadable'

export class PackageError extends Error {
  constructor(readonly error: PackageReadError) {
    super(`board package: ${error}`)
    this.name = 'PackageError'
  }
}

export { isZip }

const utf8 = new TextDecoder()
const encoder = new TextEncoder()

/**
 * Reads a package, or a plain board JSON file.
 *
 * @throws PackageError, or BoardFileDecodeError for the JSON inside.
 */
export function readGame(bytes: Uint8Array): GameFile {
  return isZip(bytes) ? readPackage(bytes) : decodeGameJson(utf8.decode(bytes))
}

function readPackage(bytes: Uint8Array): GameFile {
  let entries
  try {
    entries = readZipDirectory(bytes)
  } catch {
    throw new PackageError('archiveUnreadable')
  }
  const boardEntry = entries.get(BOARD_FILE_NAME)
  if (boardEntry === undefined) throw new PackageError('missingBoardFile')

  let boardBytes: Uint8Array
  try {
    boardBytes = extractEntry(bytes, boardEntry, MAX_BOARD_ENTRY_BYTES)
  } catch {
    throw new PackageError('archiveUnreadable')
  }

  const game = decodeGameJson(utf8.decode(boardBytes))
  const log = AppLogger.database
  const boards = resolveImages(game.boards, (path) => {
    if (!isSafeImagePath(path)) {
      log.warning(`Ignoring unsafe image path ${path}`)
      return undefined
    }
    const entry = entries.get(path)
    if (entry === undefined) {
      log.warning(`Board image missing: ${path}`)
      return undefined
    }
    if (entry.uncompressedSize > MAX_IMAGE_ENTRY_BYTES) {
      log.warning(`Board image too large: ${path}`)
      return undefined
    }
    try {
      return extractEntry(bytes, entry, MAX_IMAGE_ENTRY_BYTES)
    } catch (error) {
      log.error(`Failed to extract ${path}: ${error instanceof ZipError ? error.message : 'error'}`)
      return undefined
    }
  })
  return game.title === undefined ? { boards } : { boards, title: game.title }
}

/**
 * Writes boards as a zip package. Image paths are reassigned from each question's id so
 * they're unique; questions whose image has no bytes lose the reference. `board.json` is
 * deflated; images are stored as is, since they're already compressed.
 */
export function writePackage(boards: readonly OpenpardyBoard[], title?: string): Uint8Array {
  const assigned = assignImagePaths(boards, imageFileExtension)
  const json = encodeBoardFileJson(assigned.boards, title, { omitImageData: true })
  return writeZip([
    { path: BOARD_FILE_NAME, data: encoder.encode(json), compress: true },
    ...assigned.images.map((image) => ({ path: image.path, data: image.data, compress: false })),
  ])
}

/** A plain JSON board (`.json`), for games without pictures. */
export function writeJsonBoard(boards: readonly OpenpardyBoard[], title?: string): Uint8Array {
  return encoder.encode(encodeBoardFileJson(boards, title, { omitImageData: true }))
}
