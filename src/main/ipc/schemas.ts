/**
 * zod schemas for every payload a window sends to main (AGENTS.md › Electron security). A
 * payload that doesn't parse is dropped and logged, never acted on.
 */
import { z } from 'zod'
import { LOG_LEVELS, type LogCategory } from '../../core/logging/logEntry'
import type { AppIntent, RendererLogEntry, SettingsIntent } from '../../shared/ipc'

const id = z.string().min(1).max(128)
const amount = z.number().int().min(-1_000_000_000).max(1_000_000_000)
const boardIndex = z.number().int().min(0).max(99)

const intentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('playBuiltIn'), gameId: z.string().min(1).max(255) }),
  z.object({ type: z.literal('resumeSavedGame') }),
  z.object({ type: z.literal('discardSavedGame') }),
  z.object({ type: z.literal('completeGame') }),
  z.object({ type: z.literal('showDisplay') }),
  z.object({ type: z.literal('requestWalkthrough') }),
  z.object({ type: z.literal('finishWalkthrough') }),
  z.object({ type: z.literal('addTeam') }),
  z.object({ type: z.literal('removeTeam'), teamId: id }),
  // Longer names are cut to 100 characters by the store.
  z.object({ type: z.literal('renameTeam'), teamId: id, name: z.string().max(1_000) }),
  z.object({ type: z.literal('setTeamColor'), teamId: id, color: z.string().min(1).max(32) }),
  z.object({ type: z.literal('startGame') }),
  z.object({
    type: z.literal('selectQuestion'),
    questionId: id,
    categoryTitle: z.string().max(10_000),
  }),
  z.object({
    type: z.literal('moveHighlight'),
    direction: z.enum(['up', 'down', 'left', 'right']),
  }),
  z.object({
    type: z.literal('highlightTile'),
    position: z.object({ column: boardIndex, row: boardIndex }),
  }),
  z.object({ type: z.literal('openHighlightedQuestion') }),
  z.object({ type: z.literal('finishBoardIntro') }),
  z.object({ type: z.literal('advanceRound') }),
  z.object({ type: z.literal('showFinalOpenpardy') }),
  z.object({ type: z.literal('submitDailyDoubleWager'), teamId: id, wager: amount }),
  z.object({ type: z.literal('revealAnswer') }),
  z.object({ type: z.literal('showBoard') }),
  z.object({ type: z.literal('judgeResponse'), teamId: id, isCorrect: z.boolean() }),
  z.object({
    type: z.literal('adjustScore'),
    teamId: id,
    amount,
    reason: z.enum(['correct', 'incorrect', 'hostEdit']),
  }),
  z.object({ type: z.literal('resetScore'), teamId: id }),
  z.object({ type: z.literal('undoScore') }),
  z.object({ type: z.literal('redoScore') }),
  z.object({ type: z.literal('startTimer') }),
  z.object({ type: z.literal('pauseTimer') }),
  z.object({ type: z.literal('toggleTimer') }),
  z.object({ type: z.literal('resetTimer') }),
  z.object({ type: z.literal('addTimerSeconds'), seconds: z.number().int().min(-600).max(600) }),
  z.object({ type: z.literal('setFinalWager'), teamId: id, amount }),
  z.object({ type: z.literal('clearFinalWager'), teamId: id }),
  z.object({ type: z.literal('revealFinalOpenpardyQuestion') }),
  z.object({ type: z.literal('revealFinalAnswer'), teamId: id.nullable() }),
  z.object({ type: z.literal('buzzerRemovePhone'), teamId: id }),
  z.object({ type: z.literal('buzzerSetJoinScreen'), visible: z.boolean() }),
  z.object({ type: z.literal('buzzerCopyJoinLink') }),
  z.object({ type: z.literal('buzzerRestart') }),
  z.object({ type: z.literal('setBuzzersEnabled'), enabled: z.boolean() }),
])

const settingsIntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('setBuzzersEnabled'), enabled: z.boolean() }),
  z.object({ type: z.literal('setBuzzerPort'), port: z.number().int().min(0).max(1_000_000) }),
  z.object({ type: z.literal('setBuzzerServerMode'), mode: z.enum(['builtIn', 'external']) }),
  z.object({ type: z.literal('setExternalServerURL'), url: z.string().max(2048) }),
  z.object({ type: z.literal('setHostToken'), token: z.string().min(1).max(4096) }),
  z.object({ type: z.literal('removeHostToken') }),
])

/** The settings intent, or undefined when the payload isn't one. */
export function parseSettingsIntent(payload: unknown): SettingsIntent | undefined {
  const result = settingsIntentSchema.safeParse(payload)
  return result.success ? result.data : undefined
}

/** The intent, or undefined when the payload isn't one. */
export function parseIntent(payload: unknown): AppIntent | undefined {
  const result = intentSchema.safeParse(payload)
  return result.success ? result.data : undefined
}

const LOG_CATEGORIES: readonly [LogCategory, ...LogCategory[]] = [
  'control',
  'display',
  'database',
  'buzzer',
  'network',
]

/** Renderer lines are capped so a runaway caller can't flood the log. */
export const RENDERER_LOG_MAX_LENGTH = 2_000

const logEntrySchema = z.object({
  level: z.enum(LOG_LEVELS as [string, ...string[]]),
  category: z.enum(LOG_CATEGORIES),
  message: z.string().max(RENDERER_LOG_MAX_LENGTH),
  team: z.string().max(200).optional(),
  remote: z.string().max(200).optional(),
})

export function parseLogEntry(payload: unknown): RendererLogEntry | undefined {
  const result = logEntrySchema.safeParse(payload)
  return result.success ? (result.data as RendererLogEntry) : undefined
}

/** A question id for `game:questionImage`. */
export function parseQuestionId(payload: unknown): string | undefined {
  const result = id.safeParse(payload)
  return result.success ? result.data : undefined
}
