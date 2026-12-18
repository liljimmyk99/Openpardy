// Keys, defaults and valid ranges for the game preferences in the Settings window (port of
// the game part of Macpardy's `AppSettings`). Every read is clamped so a bad stored value
// can't reach the game. The store itself (`SettingsStore`) lives in main.

import { DEFAULT_BUZZER_PORT } from '../buzzer/constants'
import {
  boardSoundtrack,
  clampMusicVolume,
  DEFAULT_MUSIC_VOLUME,
  finalSoundtrack,
  type Soundtrack,
} from '../sound/soundtrack'
import { prefixGraphemes } from '../text/graphemes'

export const SettingsKey = {
  questionTimerSeconds: 'settings.game.questionTimerSeconds',
  finalTimerSeconds: 'settings.game.finalTimerSeconds',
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
  animationsEnabled: 'settings.display.animationsEnabled',
  /** Macpardy keeps the sound switches outside `settings.*`; the keys stay the same. */
  soundEffectsEnabled: 'sound.effectsEnabled',
  musicEnabled: 'sound.musicEnabled',
  soundtrack: 'sound.soundtrack',
  finalSoundtrack: 'sound.finalSoundtrack',
  musicVolume: 'sound.musicVolume',
} as const

/** Reads a stored value by key; `undefined` when nothing is stored. */
export type SettingsReader = (key: string) => unknown

// Question timer
export const QUESTION_TIMER_RANGE = { min: 5, max: 60 } as const
export const QUESTION_TIMER_STEP = 5
export const DEFAULT_QUESTION_TIMER_SECONDS = 15

// Final Openpardy timer (same range and step as the question timer)
export const FINAL_TIMER_RANGE = QUESTION_TIMER_RANGE
export const FINAL_TIMER_STEP = QUESTION_TIMER_STEP
export const DEFAULT_FINAL_TIMER_SECONDS = 30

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

/** Clamps to the range, then rounds to the nearest step (ties go up). */
const clampToStep = (value: number, range: { min: number; max: number }, step: number): number =>
  Math.round(clamp(value, range.min, range.max) / step) * step

export function clampQuestionTimerSeconds(value: number): number {
  return clampToStep(value, QUESTION_TIMER_RANGE, QUESTION_TIMER_STEP)
}

export function clampFinalTimerSeconds(value: number): number {
  return clampToStep(value, FINAL_TIMER_RANGE, FINAL_TIMER_STEP)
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
  /** The timer length for the Final Openpardy phases. */
  finalTimerSeconds(): number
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
    finalTimerSeconds: () => {
      const stored = storedInteger(read(SettingsKey.finalTimerSeconds))
      return stored === undefined ? DEFAULT_FINAL_TIMER_SECONDS : clampFinalTimerSeconds(stored)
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

/** A usable self-hosted server address, as `parseExternalServerURL` reads it. */
export interface ExternalServerAddress {
  /** The base URL with no trailing slash: `https://buzz.example.org/sub`. */
  readonly url: string
  /** The host name, lowercased (`::1` for `[::1]`), for logs and messages. */
  readonly host: string
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

/**
 * The server address the host typed, or undefined if it isn't usable (Macpardy
 * `AppSettings.externalServerURL(from:)`). The host token must only travel encrypted, so
 * `https://` (or `wss://`) is required; plain `http://` (or `ws://`) is accepted for loopback
 * only, to try a server on the same computer. A bare host name gets `https://`. User info, a
 * query or a fragment make it unusable; the path is kept without trailing slashes.
 */
export function parseExternalServerURL(text: string): ExternalServerAddress | undefined {
  let trimmed = text.trim()
  if (trimmed === '' || /\s/.test(trimmed)) return undefined
  if (!trimmed.includes('://')) trimmed = `https://${trimmed}`
  const match = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)$/i.exec(trimmed)
  if (match === null) return undefined
  const [, rawScheme = '', authority = '', rawPath = ''] = match
  if (authority.includes('@')) return undefined
  const hostPort = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(authority)
  if (hostPort === null) return undefined
  const [, rawHost = '', port] = hostPort
  if (port !== undefined && (Number(port) < 1 || Number(port) > 65535)) return undefined
  const hostText = rawHost.toLowerCase()
  const host = hostText.startsWith('[') ? hostText.slice(1, -1) : hostText
  if (host === '' || host.startsWith('.') || host.startsWith('-')) return undefined
  const isLoopback = LOOPBACK_HOSTS.has(host) || host.endsWith('.localhost')
  let scheme: 'https' | 'http'
  switch (rawScheme.toLowerCase()) {
    case 'https':
    case 'wss':
      scheme = 'https'
      break
    case 'http':
    case 'ws':
      if (!isLoopback) return undefined
      scheme = 'http'
      break
    default:
      return undefined
  }
  const path = rawPath.replace(/\/+$/, '')
  return { url: `${scheme}://${hostText}${port === undefined ? '' : `:${port}`}${path}`, host }
}

/** The buzzer settings, read on every use (Macpardy `AppSettings` buzzer part). */
export interface BuzzerSettings {
  enabled(): boolean
  port(): number
  serverMode(): BuzzerServerMode
  externalServerURLText(): string
  /** The entered server address, if usable. */
  externalServerAddress(): ExternalServerAddress | undefined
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
    externalServerAddress: () => {
      const stored = read(SettingsKey.externalServerURL)
      return typeof stored === 'string' ? parseExternalServerURL(stored) : undefined
    },
  }
}

// Display

export const DEFAULT_ANIMATIONS_ENABLED = true

/** The Display animates only when the setting is on and the OS doesn't ask for reduced motion. */
export function shouldAnimate(setting: boolean, reduceMotion: boolean): boolean {
  return setting && !reduceMotion
}

export interface DisplaySettings {
  animationsEnabled(): boolean
}

const storedBoolean = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback

export function displaySettings(read: SettingsReader): DisplaySettings {
  return {
    animationsEnabled: () =>
      storedBoolean(read(SettingsKey.animationsEnabled), DEFAULT_ANIMATIONS_ENABLED),
  }
}

// Sound

export const DEFAULT_SOUND_EFFECTS_ENABLED = true
export const DEFAULT_MUSIC_ENABLED = true

/** The sound settings (Macpardy `SoundPlayer`'s remembered values). */
export interface SoundSettings {
  effectsEnabled(): boolean
  musicEnabled(): boolean
  /** The board music; an unknown value, or `custom` with no file, falls back to the default. */
  soundtrack(hasCustomTrack: boolean): Soundtrack
  /** The Final Openpardy music, by the same rules from its own list. */
  finalSoundtrack(hasCustomTrack: boolean): Soundtrack
  /** 0…1. */
  musicVolume(): number
}

export function soundSettings(read: SettingsReader): SoundSettings {
  return {
    effectsEnabled: () =>
      storedBoolean(read(SettingsKey.soundEffectsEnabled), DEFAULT_SOUND_EFFECTS_ENABLED),
    musicEnabled: () => storedBoolean(read(SettingsKey.musicEnabled), DEFAULT_MUSIC_ENABLED),
    soundtrack: (hasCustomTrack) => boardSoundtrack(read(SettingsKey.soundtrack), hasCustomTrack),
    finalSoundtrack: (hasCustomTrack) =>
      finalSoundtrack(read(SettingsKey.finalSoundtrack), hasCustomTrack),
    musicVolume: () => {
      const stored = read(SettingsKey.musicVolume)
      return typeof stored === 'number' ? clampMusicVolume(stored) : DEFAULT_MUSIC_VOLUME
    },
  }
}
