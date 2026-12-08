// The board file's JSON (Macpardy `BoardPackage.BoardFile` and the `Codable` models): the
// schema, decoding with Swift-compatible error paths, and encoding in Swift's style. Zip
// handling lives in main (`main/boards/BoardPackage.ts`); this module never touches bytes on
// disk.
//
//   { "formatVersion": 2, "title"?: string, "boards": Board[] }   (format 2)
//   Board[]                                                       (legacy format 1)

import { z } from 'zod'
import type { OpenpardyBoard } from '../model/board'
import type { Category } from '../model/category'
import type { Question } from '../model/question'
import type { QuestionImage } from '../model/questionImage'
import { ROUND_WIRE, roundFromWire } from '../model/round'
import { decodeBase64, encodeBase64 } from '../util/base64'
import { jsonProblemFromZod, type JSONProblem } from './boardLoadErrors'
import { toSwiftJson, type JsonValue } from './swiftJson'

/** The newest board format this app reads and the one it writes. */
export const BOARD_FORMAT_VERSION = 2

export const BOARD_FILE_NAME = 'board.json'
export const IMAGES_DIRECTORY = 'images'

/** A game read from a file: its boards and, if the file has one, its name. */
export interface GameFile {
  readonly boards: readonly OpenpardyBoard[]
  readonly title?: string
}

/** Why a board file couldn't be read (Macpardy `BoardPackage.PackageError` + decoding). */
export type BoardFileError =
  | { readonly kind: 'json'; readonly problem: JSONProblem }
  | { readonly kind: 'unsupportedFormatVersion'; readonly version: number }

export class BoardFileDecodeError extends Error {
  constructor(readonly error: BoardFileError) {
    super(error.kind === 'json' ? `board JSON: ${error.problem.kind}` : error.kind)
    this.name = 'BoardFileDecodeError'
  }
}

// MARK: - Schema (fields in Swift's declaration order, so the first problem matches Swift's)

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A UUID as Swift decodes it (any case), written back in uppercase as Swift does. */
export const uuidSchema = z
  .string()
  .regex(UUID_PATTERN)
  .transform((id) => id.toUpperCase())

/** Swift `Int`: a whole number. */
export const intSchema = z.number().int()

/** Swift `Data`: base64 text. */
export const dataSchema = z.string().transform((text, context) => {
  const bytes = decodeBase64(text)
  if (bytes === undefined) {
    context.addIssue({ code: 'custom', message: 'not base64' })
    return z.NEVER
  }
  return bytes
})

const imageSchema = z
  .object({ path: z.string(), data: dataSchema.optional() })
  .transform((image): QuestionImage =>
    image.data === undefined ? { path: image.path } : { path: image.path, data: image.data },
  )

const questionSchema = z
  .object({
    id: uuidSchema,
    value: intSchema,
    clue: z.string(),
    response: z.string(),
    hasBeenPlayed: z.boolean(),
    isDailyDouble: z.boolean(),
    image: imageSchema.optional(),
  })
  .transform((question): Question => ({
    id: question.id,
    value: question.value,
    clue: question.clue,
    response: question.response,
    hasBeenPlayed: question.hasBeenPlayed,
    isDailyDouble: question.isDailyDouble,
    ...(question.image === undefined ? {} : { image: question.image }),
  }))

const categorySchema = z.object({
  id: uuidSchema,
  title: z.string(),
  questions: z.array(questionSchema),
})

const roundSchema = z.string().transform((value, context) => {
  const round = roundFromWire(value)
  if (round === undefined) {
    context.addIssue({ code: 'custom', message: 'unknown round' })
    return z.NEVER
  }
  return round
})

export const boardSchema = z.object({
  id: uuidSchema,
  title: z.string(),
  round: roundSchema,
  categories: z.array(categorySchema),
}) satisfies z.ZodType<OpenpardyBoard>

const boardFileSchema = z.object({
  formatVersion: intSchema,
  boards: z.array(boardSchema),
  title: z.string().optional(),
})

const legacyBoardsSchema = z.array(boardSchema)

// MARK: - Decoding

/** Parses JSON text the way Swift reads it, reporting the first problem with its field path. */
export function parseWithSchema<T>(schema: z.ZodType<T>, text: string): T {
  let raw: unknown
  try {
    raw = JSON.parse(stripBom(text))
  } catch {
    throw new BoardFileDecodeError({ kind: 'json', problem: { kind: 'notJSON', path: undefined } })
  }
  const result = schema.safeParse(raw)
  if (!result.success) {
    throw new BoardFileDecodeError({
      kind: 'json',
      problem: jsonProblemFromZod(result.error, raw),
    })
  }
  return result.data
}

function stripBom(text: string): string {
  return text.startsWith('\uFEFF') ? text.slice(1) : text
}

/** Whether the first non-whitespace character is `[` (skipping a byte-order mark). */
function startsWithArray(text: string): boolean {
  return /^[\s\uFEFF]*\[/.test(text)
}

/**
 * Decodes a format 2 board file or a legacy `Board[]` (Macpardy `decodeGameJSON`).
 *
 * @throws BoardFileDecodeError
 */
export function decodeGameJson(text: string): GameFile {
  // A top-level array is a legacy board: decode it as one, so a broken one reports the field
  // that's wrong rather than "expected an object".
  if (startsWithArray(text)) {
    return { boards: parseWithSchema(legacyBoardsSchema, text) }
  }
  const file = parseWithSchema(boardFileSchema, text)
  if (file.formatVersion > BOARD_FORMAT_VERSION) {
    throw new BoardFileDecodeError({
      kind: 'unsupportedFormatVersion',
      version: file.formatVersion,
    })
  }
  return file.title === undefined
    ? { boards: file.boards }
    : { boards: file.boards, title: file.title }
}

// MARK: - Encoding

export interface EncodeOptions {
  /** Write only each image's path, not its bytes (board packages store bytes as files). */
  readonly omitImageData: boolean
}

export function imageToJson(image: QuestionImage, options: EncodeOptions): JsonValue {
  return {
    path: image.path,
    data: options.omitImageData || image.data === undefined ? undefined : encodeBase64(image.data),
  }
}

/** A question as Swift encodes it: `hasBeenPlayed` and `isDailyDouble` are always written. */
export function questionToJson(question: Question, options: EncodeOptions): JsonValue {
  return {
    id: question.id,
    value: question.value,
    clue: question.clue,
    response: question.response,
    hasBeenPlayed: question.hasBeenPlayed,
    isDailyDouble: question.isDailyDouble,
    image: question.image === undefined ? undefined : imageToJson(question.image, options),
  }
}

export function categoryToJson(category: Category, options: EncodeOptions): JsonValue {
  return {
    id: category.id,
    title: category.title,
    questions: category.questions.map((question) => questionToJson(question, options)),
  }
}

export function boardToJson(board: OpenpardyBoard, options: EncodeOptions): JsonValue {
  return {
    id: board.id,
    title: board.title,
    round: ROUND_WIRE[board.round],
    categories: board.categories.map((category) => categoryToJson(category, options)),
  }
}

/**
 * A format 2 board file in Swift's style. Plain `.json` boards are written with
 * `omitImageData: true` too, as Macpardy does (it only saves boards without pictures as JSON).
 */
export function encodeBoardFileJson(
  boards: readonly OpenpardyBoard[],
  title: string | undefined,
  options: EncodeOptions = { omitImageData: true },
): string {
  return toSwiftJson({
    formatVersion: BOARD_FORMAT_VERSION,
    boards: boards.map((board) => boardToJson(board, options)),
    title,
  })
}

// MARK: - Images

/** Only `images/<name>` paths with no traversal are read from a package. */
export function isSafeImagePath(path: string): boolean {
  const components = path.split('/')
  const name = components[1]
  return (
    components.length === 2 &&
    components[0] === IMAGES_DIRECTORY &&
    name !== undefined &&
    name !== '' &&
    name !== '.' &&
    name !== '..' &&
    !path.includes('\\')
  )
}

function mapQuestions(
  boards: readonly OpenpardyBoard[],
  transform: (question: Question) => Question,
): OpenpardyBoard[] {
  return boards.map((board) => ({
    ...board,
    categories: board.categories.map((category) => ({
      ...category,
      questions: category.questions.map(transform),
    })),
  }))
}

/**
 * Fills in each image's bytes with `load(path)`. `undefined` keeps the reference without
 * bytes, which the Display shows as a placeholder.
 */
export function resolveImages(
  boards: readonly OpenpardyBoard[],
  load: (path: string) => Uint8Array | undefined,
): OpenpardyBoard[] {
  return mapQuestions(boards, (question) => {
    if (question.image === undefined) return question
    const data = load(question.image.path)
    return {
      ...question,
      image:
        data === undefined ? { path: question.image.path } : { path: question.image.path, data },
    }
  })
}

export interface PackageImage {
  readonly path: string
  readonly data: Uint8Array
}

/**
 * Gives every image a unique package path from its question's id
 * (`images/<lowercased id>.<ext>`), and drops references whose bytes are missing.
 */
export function assignImagePaths(
  boards: readonly OpenpardyBoard[],
  fileExtension: (data: Uint8Array) => string,
): { readonly boards: OpenpardyBoard[]; readonly images: PackageImage[] } {
  const images: PackageImage[] = []
  const updated = mapQuestions(boards, (question) => {
    if (question.image === undefined) return question
    const { data } = question.image
    if (data === undefined) {
      return {
        id: question.id,
        value: question.value,
        clue: question.clue,
        response: question.response,
        hasBeenPlayed: question.hasBeenPlayed,
        isDailyDouble: question.isDailyDouble,
      }
    }
    const path = `${IMAGES_DIRECTORY}/${question.id.toLowerCase()}.${fileExtension(data)}`
    images.push({ path, data })
    return { ...question, image: { path, data } }
  })
  return { boards: updated, images }
}
