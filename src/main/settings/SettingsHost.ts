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
import { clampMusicVolume, type Soundtrack } from '../../core/sound/soundtrack'
import type { Logger } from '../../core/logging/logger'
import type { SettingsIntent, SettingsView } from '../../shared/ipc'
import type { HostTokenStore } from '../persistence/HostTokenStore'
import type { SettingsStore } from '../persistence/SettingsStore'

export interface SettingsHostDeps {
  readonly settings: SettingsStore
  readonly tokenStore: HostTokenStore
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
    return {
      sound: {
        effectsEnabled: sound.effectsEnabled(),
        musicEnabled: sound.musicEnabled(),
        soundtrack: sound.soundtrack(),
        musicVolume: this.#draggedVolume ?? sound.musicVolume(),
        previewing: this.#previewing,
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
        log.change('SoundPlayer.soundtrack', settings.soundSettings().soundtrack(), intent.track)
        await settings.set(SettingsKey.soundtrack, intent.track)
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
