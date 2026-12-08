// Test fixtures for the game rules: injected time, ids, text, settings, logging and sound.

import en from '../../../locales/en.json'
import { createTranslator, type Translate } from '../i18n/translator'
import { createLogger, discardLogs, type Logger } from '../logging/logger'
import type { OpenpardyBoard } from '../model/board'
import { sampleBoard } from '../model/fixtures'
import type { GamePhase } from '../model/phase'
import { makeTeam, type Team } from '../model/team'
import { defaultGameSettings, type GameSettings } from '../settings/appSettings'
import type { SoundEffect, SoundSink } from '../sound/soundEffect'
import { fixedClock } from '../util/clock'
import { sequentialIds, type IdGenerator } from '../util/ids'
import { testScheduler, type TestScheduler } from '../util/scheduler'
import { GameStore, type GameStoreDeps } from './gameStore'

export const testTranslate: Translate = createTranslator(en)

export type SoundCommand =
  | { readonly kind: 'play'; readonly effect: SoundEffect; readonly fromSeconds: number }
  | { readonly kind: 'stop'; readonly effect: SoundEffect }

export interface RecordingSound extends SoundSink {
  readonly commands: SoundCommand[]
}

export function recordingSound(): RecordingSound {
  const commands: SoundCommand[] = []
  return {
    commands,
    play: (effect, fromSeconds = 0) => commands.push({ kind: 'play', effect, fromSeconds }),
    stop: (effect) => commands.push({ kind: 'stop', effect }),
  }
}

export interface TestDeps extends GameStoreDeps {
  readonly scheduler: TestScheduler
  readonly sound: RecordingSound
  readonly log: Logger
}

export function makeTestDeps(
  overrides: { settings?: GameSettings; newId?: IdGenerator } = {},
): TestDeps {
  const clock = fixedClock(1_800_000_000_000)
  return {
    clock,
    scheduler: testScheduler(clock),
    newId: overrides.newId ?? sequentialIds(),
    t: testTranslate,
    settings: overrides.settings ?? defaultGameSettings,
    log: createLogger('control', { clock, sink: discardLogs }),
    sound: recordingSound(),
  }
}

export interface TestStore {
  readonly store: GameStore
  readonly deps: TestDeps
}

/** Macpardy's `GameState(rounds:teams:phase:)`, defaulting to the sample board like `GameState()`. */
export function makeStore(
  init: {
    rounds?: (newId: IdGenerator) => readonly OpenpardyBoard[]
    teams?: readonly Team[]
    phase?: GamePhase
    currentRound?: number
  } = {},
  deps: TestDeps = makeTestDeps(),
): TestStore {
  const store = new GameStore(deps, {
    rounds: init.rounds ? init.rounds(deps.newId) : [sampleBoard(deps.newId)],
    ...(init.teams === undefined ? {} : { teams: init.teams }),
    ...(init.phase === undefined ? {} : { phase: init.phase }),
    ...(init.currentRound === undefined ? {} : { currentRound: init.currentRound }),
  })
  return { store, deps }
}

let teamIds = 0

/** A team with a unique id, for tests. */
export function team(name: string, score = 0, color = 'blue'): Team {
  teamIds++
  return makeTeam({
    id: `7EA70000-0000-4000-8000-${teamIds.toString(16).toUpperCase().padStart(12, '0')}`,
    name,
    score,
    color,
  })
}
