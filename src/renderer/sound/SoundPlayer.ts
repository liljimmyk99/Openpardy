// Plays the game's sounds in the Control window (port of Macpardy `SoundPlayer`). Main decides
// what plays and when (`SoundCommand`); this keeps one player per sound, applies the two
// switches, loops the board music and starts the timer warning part-way through.
//
// It uses `HTMLAudioElement` rather than Web Audio: the packaged app loads its pages from
// `file://`, where `fetch` can't read the sound files to decode them, but `<audio>` can play
// them. `currentTime` gives the same "start from offset" as `AVAudioPlayer`.

import type { Logger } from '../../core/logging/logger'
import { isMusic, soundVolume, type SoundEffect } from '../../core/sound/soundEffect'
import type { SoundCommand } from '../../shared/ipc'

/** The part of `HTMLAudioElement` the player uses. */
export interface AudioLike {
  volume: number
  loop: boolean
  currentTime: number
  readonly duration: number
  readonly paused: boolean
  play(): Promise<void>
  pause(): void
}

export interface SoundPlayerDeps {
  /** Creates the player for one sound (`new Audio(url)` in the app). */
  readonly createAudio: (effect: SoundEffect) => AudioLike
  readonly log: Logger
}

export interface SoundSwitches {
  readonly effectsEnabled: boolean
  readonly musicEnabled: boolean
}

export class SoundPlayer {
  readonly #players = new Map<SoundEffect, AudioLike>()
  #effectsEnabled = true
  #musicEnabled = true
  /** Whether the game wants music now (on the board); plays only if the switch is on too. */
  #wantsMusic = false

  constructor(private readonly deps: SoundPlayerDeps) {}

  get effectsEnabled(): boolean {
    return this.#effectsEnabled
  }

  get musicEnabled(): boolean {
    return this.#musicEnabled
  }

  /** Applies the stored switches. Turning effects off stops them; music follows its switch. */
  setSwitches({ effectsEnabled, musicEnabled }: SoundSwitches): void {
    if (effectsEnabled !== this.#effectsEnabled) {
      this.#effectsEnabled = effectsEnabled
      if (!effectsEnabled) this.#stopEffects()
    }
    if (musicEnabled !== this.#musicEnabled) {
      this.#musicEnabled = musicEnabled
      this.#syncMusic()
    }
  }

  handle(command: SoundCommand): void {
    switch (command.kind) {
      case 'play':
        this.play(command.effect, command.fromSeconds)
        return
      case 'stop':
        this.stop(command.effect)
        return
      case 'stopAll':
        this.stopAll()
        return
      case 'music':
        this.#wantsMusic = command.on
        this.#syncMusic()
        return
    }
  }

  /** Plays an effect once, `fromSeconds` into the file. Music goes through `handle`. */
  play(effect: SoundEffect, fromSeconds = 0): void {
    if (isMusic(effect) || !this.#effectsEnabled) return
    const player = this.#player(effect)
    if (player === undefined) return
    const duration = Number.isFinite(player.duration) ? player.duration : Infinity
    player.currentTime = Math.min(Math.max(0, fromSeconds), duration)
    this.#start(effect, player)
    this.deps.log.debug(`state: Sound ${effect} played from ${fromSeconds.toFixed(1)} s`)
  }

  stop(effect: SoundEffect): void {
    this.#players.get(effect)?.pause()
  }

  stopAll(): void {
    this.#wantsMusic = false
    for (const player of this.#players.values()) player.pause()
  }

  #stopEffects(): void {
    for (const [effect, player] of this.#players) {
      if (!isMusic(effect)) player.pause()
    }
  }

  #syncMusic(): void {
    if (this.#wantsMusic && this.#musicEnabled) {
      const music = this.#player('background_music')
      if (music === undefined || !music.paused) return
      music.loop = true
      this.#start('background_music', music)
    } else {
      this.#players.get('background_music')?.pause()
    }
  }

  #start(effect: SoundEffect, player: AudioLike): void {
    player.play().catch((error: unknown) => {
      this.deps.log.error(
        `Sound ${effect} can't play: ${error instanceof Error ? error.message : String(error)}`,
      )
    })
  }

  /** The cached player for `effect`, made on first use. A missing file never stops the game. */
  #player(effect: SoundEffect): AudioLike | undefined {
    const cached = this.#players.get(effect)
    if (cached !== undefined) return cached
    try {
      const player = this.deps.createAudio(effect)
      player.volume = soundVolume(effect)
      this.#players.set(effect, player)
      return player
    } catch (error) {
      this.deps.log.error(
        `Sound ${effect} unavailable: ${error instanceof Error ? error.message : String(error)}`,
      )
      return undefined
    }
  }
}
