// The auto-save's JSON (PORTING.md §4.3). The shape and key names follow Macpardy's
// `GameSnapshot` (`finalMacpardyWagers`, `currentQuestionID`, Swift phase raw values), with
// two choices of our own:
//
// - UUID-keyed maps are written as JSON objects keyed by UUID. Swift writes `[UUID: Int]` as a
//   flat `["<uuid>", 5, …]` array; that form is accepted when reading too.
// - `savedAt` is ISO 8601 without fractional seconds, as Swift's `.iso8601` writes it;
//   fractional seconds are accepted when reading.
//
// Image bytes are embedded as base64, so a resume never needs the board file.

import { z } from 'zod'
import {
  boardSchema,
  boardToJson,
  BoardFileDecodeError,
  intSchema,
  parseWithSchema,
  uuidSchema,
} from '../board/boardFile'
import { toSwiftJson, type JsonValue } from '../board/swiftJson'
import type { Game } from './game'
import { PHASE_WIRE, phaseFromWire } from './phase'
import type { GameSnapshot } from './snapshot'
import type { Team } from './team'

const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/

/** `2026-12-08T10:00:00Z`: Swift's `.iso8601` date strategy (whole seconds, UTC). */
export function swiftIsoDate(iso: string): string {
  return iso.replace(/\.\d+(?=Z$)/, '')
}

const teamSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  score: intSchema,
  color: z.string(),
}) satisfies z.ZodType<Team>

const gameSchema = z.object({
  rounds: z.array(boardSchema),
  currentRound: intSchema,
  teams: z.array(teamSchema),
}) satisfies z.ZodType<Game>

const phaseSchema = z.string().transform((value, context) => {
  const phase = phaseFromWire(value)
  if (phase === undefined) {
    context.addIssue({ code: 'custom', message: 'unknown phase' })
    return z.NEVER
  }
  return phase
})

/** A UUID-keyed map: a JSON object, or Swift's flat `[key, value, key, value, …]` array. */
function uuidMap<T>(valueSchema: z.ZodType<T>) {
  const fromObject = z.record(z.string(), valueSchema).transform((record, context) => {
    const out: Record<string, T> = {}
    for (const [key, value] of Object.entries(record)) {
      const id = uuidSchema.safeParse(key)
      if (!id.success) {
        context.addIssue({ code: 'custom', message: 'key is not a UUID', path: [key] })
        return z.NEVER
      }
      out[id.data] = value
    }
    return out
  })
  const fromFlatArray = z.array(z.unknown()).transform((items, context) => {
    if (items.length % 2 !== 0) {
      context.addIssue({ code: 'custom', message: 'odd number of map entries' })
      return z.NEVER
    }
    const out: Record<string, T> = {}
    for (let index = 0; index < items.length; index += 2) {
      const id = uuidSchema.safeParse(items[index])
      const value = valueSchema.safeParse(items[index + 1])
      if (!id.success || !value.success) {
        context.addIssue({ code: 'custom', message: 'bad map entry', path: [index] })
        return z.NEVER
      }
      out[id.data] = value.data
    }
    return out
  })
  return z.union([fromObject, fromFlatArray])
}

const snapshotSchema = z
  .object({
    schemaVersion: intSchema,
    savedAt: z.string().regex(ISO_8601),
    game: gameSchema,
    phase: phaseSchema,
    currentQuestionID: uuidSchema.optional(),
    currentCategoryTitle: z.string().optional(),
    dailyDoubleTeamID: uuidSchema.optional(),
    dailyDoubleWager: intSchema,
    finalMacpardyWagers: uuidMap(intSchema),
    finalMacpardyAnswers: uuidMap(z.string()).optional(),
    finalMacpardyRevealedTeamID: uuidSchema.optional(),
  })
  .transform((raw): GameSnapshot => ({
    schemaVersion: raw.schemaVersion,
    savedAt: raw.savedAt,
    game: raw.game,
    phase: raw.phase,
    ...(raw.currentQuestionID === undefined ? {} : { currentQuestionId: raw.currentQuestionID }),
    ...(raw.currentCategoryTitle === undefined
      ? {}
      : { currentCategoryTitle: raw.currentCategoryTitle }),
    ...(raw.dailyDoubleTeamID === undefined ? {} : { dailyDoubleTeamId: raw.dailyDoubleTeamID }),
    dailyDoubleWager: raw.dailyDoubleWager,
    finalOpenpardyWagers: raw.finalMacpardyWagers,
    ...(raw.finalMacpardyAnswers === undefined
      ? {}
      : { finalOpenpardyAnswers: raw.finalMacpardyAnswers }),
    ...(raw.finalMacpardyRevealedTeamID === undefined
      ? {}
      : { finalOpenpardyRevealedTeamId: raw.finalMacpardyRevealedTeamID }),
  }))

/** The save file's text: Swift-style JSON with Macpardy's keys and embedded image bytes. */
export function encodeSnapshot(snapshot: GameSnapshot): string {
  const game: JsonValue = {
    rounds: snapshot.game.rounds.map((board) => boardToJson(board, { omitImageData: false })),
    currentRound: snapshot.game.currentRound,
    teams: snapshot.game.teams.map((team) => ({ ...team })),
  }
  return toSwiftJson({
    schemaVersion: snapshot.schemaVersion,
    savedAt: swiftIsoDate(snapshot.savedAt),
    game,
    phase: PHASE_WIRE[snapshot.phase],
    currentQuestionID: snapshot.currentQuestionId,
    currentCategoryTitle: snapshot.currentCategoryTitle,
    dailyDoubleTeamID: snapshot.dailyDoubleTeamId,
    dailyDoubleWager: snapshot.dailyDoubleWager,
    finalMacpardyWagers: { ...snapshot.finalOpenpardyWagers },
    finalMacpardyAnswers:
      snapshot.finalOpenpardyAnswers === undefined
        ? undefined
        : { ...snapshot.finalOpenpardyAnswers },
    finalMacpardyRevealedTeamID: snapshot.finalOpenpardyRevealedTeamId,
  })
}

/**
 * Reads a save. Doesn't check `schemaVersion`; the caller decides what to do with other
 * versions.
 *
 * @throws BoardFileDecodeError when the text isn't a snapshot.
 */
export function decodeSnapshot(text: string): GameSnapshot {
  return parseWithSchema(snapshotSchema, text)
}

export { BoardFileDecodeError as SnapshotDecodeError }
