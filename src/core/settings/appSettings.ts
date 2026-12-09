// Keys, defaults and valid ranges for the game preferences in the Settings window (port of
// the game part of Macpardy's `AppSettings`). Every read is clamped so a bad stored value
// can't reach the game. The store itself (`SettingsStore`) lives in main.

import { DEFAULT_BUZZER_PORT } from '../buzzer/constants'
import { prefixGraphemes } from '../text/graphemes'

export const SettingsKey = {
  questionTimerSeconds: 'settings.game.questionTimerSeconds',
  responseSeconds: 'settings.game.responseSeconds',
  defaultTeamCount: 'settings.game.defaultTeamCount',
  teamNamePrefix: 'settings.game.teamName.',
  /** Set once the first-time walkthrough is finished or skipped. */
  walkthroughSeen: 'settings.general.walkthroughSeen',
  buzzersEnabled: 'settings.buzzers.enabled',
  buzzerPort: 'settings.buzzers.port',
  buzzerServerMode: 'settings.buzzers.serverMode',
  /** Stored as typed; parsed when the self-hosted server is used. */
  externalServerURL: 'settings.buzzers.externalServerURL',
} as const

/** Reads a stored value by key; `undefined` when nothing is stored. */
export type SettingsReader = (key: string) => unknown

// Question timer
export const QUESTION_TIMER_RANGE = { min: 5, max: 60 } as const
export const QUESTION_TIMER_STEP = 5
export const DEFAULT_QUESTION_TIMER_SECONDS = 15

// Response timer
export const RESPONSE_RANGE = { min: 3, max: 30 } as const
export const DEFAULT_RESPONSE_SECONDS = 5

// Teams (the max is `TEAM_MAX_COUNT` in core/model/team.ts)
export const TEAM_COUNT_RANGE = { min: 1, max: 6 } as const
export const DEFAULT_TEAM_COUNT = 3
export const TEAM_NAME_MAX_LENGTH = 100

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max)

const storedInteger = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) ? value : undefined

export function clampQuestionTimerSeconds(value: number): number {
  const clamped = clamp(value, QUESTION_TIMER_RANGE.min, QUESTION_TIMER_RANGE.max)
  // Round to the nearest step (ties go up).
  return Math.round(clamped / QUESTION_TIMER_STEP) * QUESTION_TIMER_STEP
}

export function clampResponseSeconds(value: number): number {
  return clamp(value, RESPONSE_RANGE.min, RESPONSE_RANGE.max)
}

export function clampTeamCount(value: number): number {
  return clamp(value, TEAM_COUNT_RANGE.min, TEAM_COUNT_RANGE.max)
}

export function clampTeamName(value: string): string {
  return prefixGraphemes(value.trim(), TEAM_NAME_MAX_LENGTH)
}

/** The settings the game rules read. Read on every use, so a change applies from then on. */
export interface GameSettings {
  questionTimerSeconds(): number
  responseSeconds(): number
  defaultTeamCount(): number
  /** The name set for team `index` (0-based), or undefined to use the built-in "Team N". */
  customTeamName(index: number): string | undefined
}

export function gameSettings(read: SettingsReader): GameSettings {
  return {
    questionTimerSeconds: () => {
      const stored = storedInteger(read(SettingsKey.questionTimerSeconds))
      return stored === undefined
        ? DEFAULT_QUESTION_TIMER_SECONDS
        : clampQuestionTimerSeconds(stored)
    },
    responseSeconds: () => {
      const stored = storedInteger(read(SettingsKey.responseSeconds))
      return stored === undefined ? DEFAULT_RESPONSE_SECONDS : clampResponseSeconds(stored)
    },
    defaultTeamCount: () => {
      const stored = storedInteger(read(SettingsKey.defaultTeamCount))
      return stored === undefined ? DEFAULT_TEAM_COUNT : clampTeamCount(stored)
    },
    customTeamName: (index) => {
      const stored = read(`${SettingsKey.teamNamePrefix}${index}`)
      if (typeof stored !== 'string') return undefined
      const name = clampTeamName(stored)
      return name === '' ? undefined : name
    },
  }
}

/** Settings with nothing stored: every default. */
export const defaultGameSettings: GameSettings = gameSettings(() => undefined)

// Buzzer server

export const DEFAULT_BUZZERS_ENABLED = true
/** Ports below 1024 need admin rights on macOS and Linux. */
export const PORT_RANGE = { min: 1024, max: 65535 } as const
export { DEFAULT_BUZZER_PORT }

/** Where the buzzer server runs. The host token lives in the OS keystore, not here. */
export type BuzzerServerMode = 'builtIn' | 'external'
export const DEFAULT_BUZZER_SERVER_MODE: BuzzerServerMode = 'builtIn'

export function clampPort(value: number): number {
  return clamp(value, PORT_RANGE.min, PORT_RANGE.max)
}

/** The buzzer settings, read on every use (Macpardy `AppSettings` buzzer part). */
export interface BuzzerSettings {
  enabled(): boolean
  port(): number
  serverMode(): BuzzerServerMode
  externalServerURLText(): string
}

export function buzzerSettings(read: SettingsReader): BuzzerSettings {
  return {
    enabled: () => {
      const stored = read(SettingsKey.buzzersEnabled)
      return typeof stored === 'boolean' ? stored : DEFAULT_BUZZERS_ENABLED
    },
    port: () => {
      const stored = storedInteger(read(SettingsKey.buzzerPort))
      return stored === undefined ? DEFAULT_BUZZER_PORT : clampPort(stored)
    },
    serverMode: () => {
      const stored = read(SettingsKey.buzzerServerMode)
      return stored === 'builtIn' || stored === 'external' ? stored : DEFAULT_BUZZER_SERVER_MODE
    },
    externalServerURLText: () => {
      const stored = read(SettingsKey.externalServerURL)
      return typeof stored === 'string' ? stored : ''
    },
  }
}
