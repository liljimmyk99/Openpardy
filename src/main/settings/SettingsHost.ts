// The Settings window's model in main: reads the settings file and the host token store,
// applies the window's intents (clamped and checked here, not in the window), logs each change
// as `state: AppSettings.<name>: old → new`, and tells subscribers when anything changed.
//
// The server address is logged by its host only, and the host token never: only that one was
// saved or removed. Team names are logged by length, as text fields are.

import {
  clampFinalTimerSeconds,
  clampPort,
  clampQuestionTimerSeconds,
  clampResponseSeconds,
  clampTeamCount,
  clampTeamName,
  FINAL_TIMER_RANGE,
  FINAL_TIMER_STEP,
  PORT_RANGE,
  QUESTION_TIMER_RANGE,
  QUESTION_TIMER_STEP,
  RESPONSE_RANGE,
  SettingsKey,
  TEAM_COUNT_RANGE,
  TEAM_NAME_MAX_LENGTH,
} from '../../core/settings/appSettings'
import { TEAM_MAX_COUNT } from '../../core/model/team'
import {
  BOARD_SOUNDTRACKS,
  clampMusicVolume,
  DEFAULT_FINAL_SOUNDTRACK,
  DEFAULT_SOUNDTRACK,
  FINAL_SOUNDTRACKS,
  type Soundtrack,
} from '../../core/sound/soundtrack'
import path from 'node:path'
import { AppLogger } from '../logging/AppLogger'
import type { Logger } from '../../core/logging/logger'
import type { SettingsIntent, SettingsView } from '../../shared/ipc'
import type { HostTokenStore } from '../persistence/HostTokenStore'
import type { CustomTrackStore } from '../sound/CustomTrackStore'
import { customTrackUrl } from '../sound/musicUrl'
import type { SettingsStore } from '../persistence/SettingsStore'

export interface SettingsHostDeps {
  readonly settings: SettingsStore
  readonly tokenStore: HostTokenStore
  readonly customTrack: CustomTrackStore
  /** Asks the host for an audio file (Add Audio File…); undefined when cancelled. */
  readonly pickAudioFile: () => Promise<string | undefined>
  /** Tells the host the picked file couldn't be added. */
  readonly addTrackFailed: (error: unknown) => void
  readonly log: Logger
}

export class SettingsHost {
  readonly #listeners = new Set<(view: SettingsView) => void>()
  /** Not stored: a preview ends with the screen that started it. */
  #previewing: Soundtrack | null = null
  #draggedVolume: number | undefined

  constructor(private readonly deps: SettingsHostDeps) {
    deps.settings.onChange(() => {
      this.#emit()
    })
  }

  view(): SettingsView {
    const buzzers = this.deps.settings.buzzerSettings()
    const urlText = buzzers.externalServerURLText()
    const game = this.deps.settings.gameSettings()
    const sound = this.deps.settings.soundSettings()
    const customTrack = this.deps.customTrack
    return {
      sound: {
        effectsEnabled: sound.effectsEnabled(),
        musicEnabled: sound.musicEnabled(),
        soundtrack: sound.soundtrack(this.#hasCustomTrack),
        finalSoundtrack: sound.finalSoundtrack(this.#hasCustomTrack),
        musicVolume: this.#draggedVolume ?? sound.musicVolume(),
        previewing: this.#previewing,
        customTrack:
          customTrack.fileName === undefined
            ? null
            : { name: customTrack.fileName, url: customTrackUrl(customTrack.revision) },
      },
      game: {
        questionTimerSeconds: game.questionTimerSeconds(),
        questionTimerRange: { ...QUESTION_TIMER_RANGE, step: QUESTION_TIMER_STEP },
        finalTimerSeconds: game.finalTimerSeconds(),
        finalTimerRange: { ...FINAL_TIMER_RANGE, step: FINAL_TIMER_STEP },
        responseSeconds: game.responseSeconds(),
        responseRange: { ...RESPONSE_RANGE, step: 1 },
        defaultTeamCount: game.defaultTeamCount(),
        teamCountRange: { ...TEAM_COUNT_RANGE, step: 1 },
        teamNames: Array.from({ length: TEAM_MAX_COUNT }, (_, i) => game.customTeamName(i) ?? ''),
        teamNameMaxLength: TEAM_NAME_MAX_LENGTH,
      },
      display: { animationsEnabled: this.deps.settings.displaySettings().animationsEnabled() },
      buzzers: {
        enabled: buzzers.enabled(),
        port: buzzers.port(),
        portRange: { min: PORT_RANGE.min, max: PORT_RANGE.max },
        serverMode: buzzers.serverMode(),
        externalServerURL: urlText,
        externalServerURLValid: buzzers.externalServerAddress() !== undefined,
        hasSavedToken: (this.deps.tokenStore.token() ?? '') !== '',
        canSaveToken: this.deps.tokenStore.canSave,
      },
    }
  }

  /** Calls `listener` with the view now and on every change. Returns an unsubscribe. */
  subscribe(listener: (view: SettingsView) => void): () => void {
    this.#listeners.add(listener)
    listener(this.view())
    return () => {
      this.#listeners.delete(listener)
    }
  }

  async dispatch(intent: SettingsIntent): Promise<void> {
    const { settings, log } = this.deps
    const buzzers = settings.buzzerSettings()
    const game = settings.gameSettings()
    switch (intent.type) {
      case 'setSoundEffectsEnabled':
        log.change(
          'SoundPlayer.effectsEnabled',
          settings.soundSettings().effectsEnabled(),
          intent.enabled,
        )
        await settings.set(SettingsKey.soundEffectsEnabled, intent.enabled)
        return
      case 'setMusicEnabled':
        log.change(
          'SoundPlayer.musicEnabled',
          settings.soundSettings().musicEnabled(),
          intent.enabled,
        )
        await settings.set(SettingsKey.musicEnabled, intent.enabled)
        return
      case 'setSoundtrack':
        if (!this.#offers(BOARD_SOUNDTRACKS, intent.track)) return
        log.change(
          'SoundPlayer.soundtrack',
          settings.soundSettings().soundtrack(this.#hasCustomTrack),
          intent.track,
        )
        await settings.set(SettingsKey.soundtrack, intent.track)
        return
      case 'setFinalSoundtrack':
        if (!this.#offers(FINAL_SOUNDTRACKS, intent.track)) return
        log.change(
          'SoundPlayer.finalSoundtrack',
          settings.soundSettings().finalSoundtrack(this.#hasCustomTrack),
          intent.track,
        )
        await settings.set(SettingsKey.finalSoundtrack, intent.track)
        return
      case 'addCustomTrack':
        await this.#addCustomTrack()
        return
      case 'removeCustomTrack':
        await this.#removeCustomTrack()
        return
      case 'setMusicVolume': {
        const volume = Math.round(clampMusicVolume(intent.volume) * 100) / 100
        // While the slider moves the music follows it; the file and the log wait for release.
        if (!intent.done) {
          this.#draggedVolume = volume
          this.#emit()
          return
        }
        this.#draggedVolume = undefined
        log.state(`SoundPlayer.musicVolume: ${Math.round(volume * 100)}%`)
        await settings.set(SettingsKey.musicVolume, volume)
        this.#emit()
        return
      }
      case 'togglePreview':
        this.#setPreviewing(this.#previewing === intent.track ? null : intent.track)
        return
      case 'stopPreview':
        this.#setPreviewing(null)
        return
      case 'setQuestionTimerSeconds': {
        const seconds = clampQuestionTimerSeconds(intent.seconds)
        log.change('AppSettings.questionTimerSeconds', game.questionTimerSeconds(), seconds)
        await settings.set(SettingsKey.questionTimerSeconds, seconds)
        this.#emit()
        return
      }
      case 'setFinalTimerSeconds': {
        const seconds = clampFinalTimerSeconds(intent.seconds)
        log.change('AppSettings.finalTimerSeconds', game.finalTimerSeconds(), seconds)
        await settings.set(SettingsKey.finalTimerSeconds, seconds)
        this.#emit()
        return
      }
      case 'setResponseSeconds': {
        const seconds = clampResponseSeconds(intent.seconds)
        log.change('AppSettings.responseSeconds', game.responseSeconds(), seconds)
        await settings.set(SettingsKey.responseSeconds, seconds)
        this.#emit()
        return
      }
      case 'setDefaultTeamCount': {
        const count = clampTeamCount(intent.count)
        log.change('AppSettings.defaultTeamCount', game.defaultTeamCount(), count)
        await settings.set(SettingsKey.defaultTeamCount, count)
        this.#emit()
        return
      }
      case 'setTeamName': {
        const name = clampTeamName(intent.name)
        const before = game.customTeamName(intent.index) ?? ''
        if (before !== name) {
          log.state(`AppSettings.teamName[${intent.index}] committed (${name.length} characters)`)
        }
        await settings.set(`${SettingsKey.teamNamePrefix}${intent.index}`, name)
        this.#emit()
        return
      }
      case 'setAnimationsEnabled':
        log.change(
          'AppSettings.animationsEnabled',
          settings.displaySettings().animationsEnabled(),
          intent.enabled,
        )
        await settings.set(SettingsKey.animationsEnabled, intent.enabled)
        return
      case 'setBuzzersEnabled':
        log.change('AppSettings.buzzersEnabled', buzzers.enabled(), intent.enabled)
        await settings.set(SettingsKey.buzzersEnabled, intent.enabled)
        return
      case 'setBuzzerPort': {
        const port = clampPort(intent.port)
        log.change('AppSettings.buzzerPort', buzzers.port(), port)
        await settings.set(SettingsKey.buzzerPort, port)
        // A clamped value equal to the stored one changes nothing; the field still resets.
        this.#emit()
        return
      }
      case 'setBuzzerServerMode':
        log.change('AppSettings.buzzerServerMode', buzzers.serverMode(), intent.mode)
        await settings.set(SettingsKey.buzzerServerMode, intent.mode)
        return
      case 'setExternalServerURL': {
        const before = buzzers.externalServerAddress()?.host ?? 'none'
        await settings.set(SettingsKey.externalServerURL, intent.url.trim())
        const after = settings.buzzerSettings().externalServerAddress()?.host ?? 'none'
        log.change('AppSettings.externalServerHost', before, after)
        this.#emit()
        return
      }
      case 'setHostToken':
        await this.deps.tokenStore.setToken(intent.token)
        log.state('Buzzer host token saved')
        this.#emit()
        return
      case 'removeHostToken':
        await this.deps.tokenStore.setToken('')
        log.state('Buzzer host token removed')
        this.#emit()
        return
    }
  }

  /** Whether `track` can be picked from `list` (the host's own track once it's added). */
  #offers(list: readonly Soundtrack[], track: Soundtrack): boolean {
    return track === 'custom' ? this.#hasCustomTrack : list.includes(track)
  }

  get #hasCustomTrack(): boolean {
    return this.deps.customTrack.fileName !== undefined
  }

  /** Macpardy `importCustomTrack`: copies the file in and chooses it. */
  async #addCustomTrack(): Promise<void> {
    const { customTrack, settings, log } = this.deps
    const source = await this.deps.pickAudioFile()
    if (source === undefined) {
      log.debug('nav: Soundtrack file picker cancelled')
      return
    }
    log.debug(`nav: Soundtrack file picked: ${path.basename(source)}`)
    if (this.#previewing === 'custom') this.#setPreviewing(null)
    try {
      await customTrack.import(source)
    } catch (error) {
      AppLogger.database.error(`Custom soundtrack not added: ${errorName(error)}`)
      // A failed swap can lose the old copy too: don't point at nothing.
      if (!this.#hasCustomTrack) await this.#resetCustomChoices()
      this.#emit()
      this.deps.addTrackFailed(error)
      return
    }
    AppLogger.database.state('Custom soundtrack added')
    if (settings.soundSettings().soundtrack(true) !== 'custom') {
      log.change('SoundPlayer.soundtrack', settings.soundSettings().soundtrack(true), 'custom')
      await settings.set(SettingsKey.soundtrack, 'custom')
    }
    this.#emit()
  }

  /** Macpardy `removeCustomTrack`: where it was chosen, the default plays instead. */
  async #removeCustomTrack(): Promise<void> {
    if (this.#previewing === 'custom') this.#setPreviewing(null)
    await this.#resetCustomChoices()
    await this.deps.customTrack.remove()
    AppLogger.database.state('Custom soundtrack removed')
    this.#emit()
  }

  /** Puts each list that used the host's own track back to its default. */
  async #resetCustomChoices(): Promise<void> {
    const { settings, log } = this.deps
    if (settings.get(SettingsKey.soundtrack) === 'custom') {
      log.change('SoundPlayer.soundtrack', 'custom', DEFAULT_SOUNDTRACK)
      await settings.set(SettingsKey.soundtrack, DEFAULT_SOUNDTRACK)
    }
    if (settings.get(SettingsKey.finalSoundtrack) === 'custom') {
      log.change('SoundPlayer.finalSoundtrack', 'custom', DEFAULT_FINAL_SOUNDTRACK)
      await settings.set(SettingsKey.finalSoundtrack, DEFAULT_FINAL_SOUNDTRACK)
    }
  }

  /** Ends any preview, e.g. when the Settings window closes. */
  stopPreview(): void {
    this.#setPreviewing(null)
  }

  #setPreviewing(track: Soundtrack | null): void {
    if (track === this.#previewing) return
    this.deps.log.state(
      track === null ? 'Soundtrack preview stopped' : `Soundtrack preview: ${track}`,
    )
    this.#previewing = track
    this.#emit()
  }

  #emit(): void {
    const view = this.view()
    for (const listener of this.#listeners) listener(view)
  }
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')
