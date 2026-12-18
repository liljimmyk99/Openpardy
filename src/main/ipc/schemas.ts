/**
 * zod schemas for every payload a window sends to main (AGENTS.md › Electron security). A
 * payload that doesn't parse is dropped and logged, never acted on.
 */
import { z } from 'zod'
import { runDateFromFileName } from '../../core/logging/logLine'
import { LOG_LEVELS, type LogCategory } from '../../core/logging/logEntry'
import { CATEGORIES_PER_ROUND, CLUES_PER_CATEGORY } from '../../core/board/boardDraft'
import { MAX_IMAGE_ENTRY_BYTES } from '../boards/BoardPackage'
import { TEAM_MAX_COUNT } from '../../core/model/team'
import { isSoundtrack } from '../../core/sound/soundtrack'
import type {
  AppIntent,
  BoardOpenAnswer,
  UndoMenuStateView,
  EditorOpenRequest,
  EditorSaveRequest,
  RendererLogEntry,
  SettingsIntent,
} from '../../shared/ipc'

const id = z.string().min(1).max(128)
const amount = z.number().int().min(-1_000_000_000).max(1_000_000_000)
const boardIndex = z.number().int().min(0).max(99)
const soundtrack = z.string().refine(isSoundtrack)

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
  z.object({ type: z.literal('setSoundEffectsEnabled'), enabled: z.boolean() }),
  z.object({ type: z.literal('setMusicEnabled'), enabled: z.boolean() }),
  z.object({ type: z.literal('setSoundtrack'), track: soundtrack }),
  z.object({ type: z.literal('setFinalSoundtrack'), track: soundtrack }),
  z.object({
    type: z.literal('setMusicVolume'),
    volume: z.number().min(0).max(1),
    done: z.boolean(),
  }),
  z.object({ type: z.literal('togglePreview'), track: soundtrack }),
  z.object({ type: z.literal('stopPreview') }),
  z.object({ type: z.literal('addCustomTrack') }),
  z.object({ type: z.literal('removeCustomTrack') }),
  z.object({
    type: z.literal('setQuestionTimerSeconds'),
    seconds: z.number().int().min(0).max(10_000),
  }),
  z.object({
    type: z.literal('setFinalTimerSeconds'),
    seconds: z.number().int().min(0).max(10_000),
  }),
  z.object({ type: z.literal('setResponseSeconds'), seconds: z.number().int().min(0).max(10_000) }),
  z.object({ type: z.literal('setDefaultTeamCount'), count: z.number().int().min(0).max(100) }),
  z.object({
    type: z.literal('setTeamName'),
    index: z
      .number()
      .int()
      .min(0)
      .max(TEAM_MAX_COUNT - 1),
    name: z.string().max(4096),
  }),
  z.object({ type: z.literal('setAnimationsEnabled'), enabled: z.boolean() }),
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

/** A run file name for `logs:readRun`: only names of run files, so nothing else can be read. */
export function parseLogRunName(payload: unknown): string | undefined {
  const result = z.string().max(200).safeParse(payload)
  if (!result.success) return undefined
  return runDateFromFileName(result.data) === undefined ? undefined : result.data
}

/** A question id for `game:questionImage`. */
export function parseQuestionId(payload: unknown): string | undefined {
  const result = id.safeParse(payload)
  return result.success ? result.data : undefined
}

// MARK: - Board editor

/** Longest text a single editor field may hold. */
export const EDITOR_TEXT_MAX_LENGTH = 10_000

const editorText = z.string().max(EDITOR_TEXT_MAX_LENGTH)
const pointValue = z.number().int().min(0).max(1_000_000)

const draftQuestionSchema = z.object({
  value: pointValue,
  clue: editorText,
  response: editorText,
  isDailyDouble: z.boolean(),
  image: z
    .object({
      path: z.string().min(1).max(255),
      data: z
        .instanceof(Uint8Array)
        .refine((data) => data.byteLength <= MAX_IMAGE_ENTRY_BYTES)
        .optional(),
    })
    .optional(),
})

const draftCategorySchema = z.object({
  id,
  title: editorText,
  questions: z.array(draftQuestionSchema).length(CLUES_PER_CATEGORY),
})

const roundValues = z.array(pointValue).length(CLUES_PER_CATEGORY)
const roundCategories = z.array(draftCategorySchema).length(CATEGORIES_PER_ROUND)

const boardDraftSchema = z.object({
  title: editorText,
  round1Title: editorText,
  round1Categories: roundCategories,
  round1Values: roundValues,
  round2Title: editorText,
  round2Categories: roundCategories,
  round2Values: roundValues,
  finalTitle: editorText,
  finalOpenpardy: z.object({ category: editorText, clue: editorText, response: editorText }),
})

const fileName = z.string().min(1).max(255)

const editorSaveRequestSchema = z.object({
  draft: boardDraftSchema,
  format: z.enum(['package', 'json']),
  suggestedFilename: fileName.optional(),
})

/** What to save, or undefined when the payload isn't a full 6 × 5 game. */
export function parseEditorSaveRequest(payload: unknown): EditorSaveRequest | undefined {
  const result = editorSaveRequestSchema.safeParse(payload)
  // zod leaves optional fields out when they're missing, as `exactOptionalPropertyTypes` wants.
  return result.success ? (result.data as EditorSaveRequest) : undefined
}

const editorOpenRequestSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('new') }),
  z.object({ kind: z.literal('builtIn'), gameId: fileName, force: z.boolean() }),
  z.object({ kind: z.literal('file'), force: z.boolean() }),
])

export function parseEditorOpenRequest(payload: unknown): EditorOpenRequest | undefined {
  const result = editorOpenRequestSchema.safeParse(payload)
  return result.success ? result.data : undefined
}

export function parseBoolean(payload: unknown): boolean | undefined {
  const result = z.boolean().safeParse(payload)
  return result.success ? result.data : undefined
}

export function parseCloseResolution(payload: unknown): { proceed: boolean } | undefined {
  const result = z.object({ proceed: z.boolean() }).safeParse(payload)
  return result.success ? result.data : undefined
}

const undoStepName = z.string().min(1).max(100)

const undoMenuStateSchema = z.object({
  canUndo: z.boolean(),
  canRedo: z.boolean(),
  undoName: undoStepName.optional(),
  redoName: undoStepName.optional(),
})

/** The editor's Undo / Redo state, for the Edit menu. */
export function parseUndoMenuState(payload: unknown): UndoMenuStateView | undefined {
  const result = undoMenuStateSchema.safeParse(payload)
  return result.success ? (result.data as UndoMenuStateView) : undefined
}

const boardOpenAnswerSchema = z.object({
  id: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  choice: z.enum(['play', 'edit', 'confirm', 'cancel']),
})

/** The Control window's answer to a board-open prompt. */
export function parseBoardOpenAnswer(payload: unknown): BoardOpenAnswer | undefined {
  const result = boardOpenAnswerSchema.safeParse(payload)
  return result.success ? result.data : undefined
}
