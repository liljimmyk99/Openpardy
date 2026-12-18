// Plays the game's sounds in the Control window (port of Macpardy `SoundPlayer`). Main decides
// what plays and when (`SoundCommand`) and owns the sound settings; this keeps one player per
// effect, loops the chosen board or Final soundtrack, plays previews and starts the timer warning part-way
// through.
//
// It uses `HTMLAudioElement` rather than Web Audio: the packaged app loads its pages from
// `file://`, where `fetch` can't read the sound files to decode them, but `<audio>` can play
// them. `currentTime` gives the same "start from offset" as `AVAudioPlayer`.

import type { Logger } from '../../core/logging/logger'
import type { MusicCue } from '../../core/sound/soundCue'
import type { SoundEffect } from '../../core/sound/soundEffect'
import type { BundledSoundtrack, Soundtrack } from '../../core/sound/soundtrack'
import type { SettingsView, SoundCommand } from '../../shared/ipc'

/** The part of `HTMLAudioElement` the player uses. */
export interface AudioLike {
  volume: number
  loop: boolean
  currentTime: number
  readonly duration: number
  readonly paused: boolean
  addEventListener(type: 'ended', listener: () => void): void
  play(): Promise<void>
  pause(): void
}

export interface SoundPlayerDeps {
  /** Creates a player for a sound file (`new Audio(url)` in the app). */
  readonly createAudio: (url: string) => AudioLike
  readonly effectUrl: (effect: SoundEffect) => string
  readonly trackUrl: (track: BundledSoundtrack) => string
  /** A preview played to its end or couldn't play: main clears `previewing`. */
  readonly onPreviewEnded: () => void
  readonly log: Logger
}

export type SoundSettingsView = SettingsView['sound']

interface TrackPlayer {
  readonly track: Soundtrack
  /** Compared rather than the track, so a replaced custom file reloads. */
  readonly url: string
  readonly audio: AudioLike
}

export class SoundPlayer {
  readonly #effects = new Map<SoundEffect, AudioLike>()
  #settings: SoundSettingsView = {
    effectsEnabled: true,
    musicEnabled: true,
    soundtrack: 'boardRoom',
    finalSoundtrack: 'suddenDeathFinale',
    musicVolume: 0.25,
    previewing: null,
    customTrack: null,
  }
  /** The loop the game wants now; plays only if the switch is on too. */
  #wantedMusic: MusicCue | null = null
  #music: TrackPlayer | undefined
  #preview: TrackPlayer | undefined

  constructor(private readonly deps: SoundPlayerDeps) {}

  get settings(): SoundSettingsView {
    return this.#settings
  }

  /** Applies main's sound settings. Turning effects off stops them; music follows the rest. */
  apply(settings: SoundSettingsView): void {
    const effectsWereOn = this.#settings.effectsEnabled
    this.#settings = settings
    if (effectsWereOn && !settings.effectsEnabled) this.#stopEffects()
    this.#syncMusic()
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
        this.#wantedMusic = command.music
        this.#syncMusic()
        return
    }
  }

  /** Plays an effect once, `fromSeconds` into the file. */
  play(effect: SoundEffect, fromSeconds = 0): void {
    if (!this.#settings.effectsEnabled) return
    const player = this.#effect(effect)
    if (player === undefined) return
    const duration = Number.isFinite(player.duration) ? player.duration : Infinity
    player.currentTime = Math.min(Math.max(0, fromSeconds), duration)
    this.#start(effect, player)
    this.deps.log.debug(`state: Sound ${effect} played from ${fromSeconds.toFixed(1)} s`)
  }

  stop(effect: SoundEffect): void {
    this.#effects.get(effect)?.pause()
  }

  stopAll(): void {
    this.#wantedMusic = null
    this.#stopEffects()
    this.#music?.audio.pause()
  }

  #stopEffects(): void {
    for (const player of this.#effects.values()) player.pause()
  }

  #syncMusic(): void {
    const { musicEnabled, musicVolume, previewing } = this.#settings
    this.#syncPreview(previewing)
    if (this.#wantedMusic !== null && musicEnabled && previewing === null) {
      const soundtrack =
        this.#wantedMusic === 'final' ? this.#settings.finalSoundtrack : this.#settings.soundtrack
      if (this.#music?.url !== this.#url(soundtrack)) {
        this.#music?.audio.pause()
        this.#music = this.#load(soundtrack)
        if (this.#music !== undefined) this.#music.audio.loop = true
      }
      const music = this.#music
      if (music === undefined) return
      music.audio.volume = musicVolume
      if (music.audio.paused) {
        this.#start(music.track, music.audio)
        this.deps.log.debug(`state: Music ${music.track} playing (looping)`)
      }
    } else {
      this.#music?.audio.pause()
    }
  }

  /** Plays `track` once from the start, or stops the preview when it's null. */
  #syncPreview(track: Soundtrack | null): void {
    const current = this.#preview
    if (current !== undefined && track !== null && current.url === this.#url(track)) {
      current.audio.volume = this.#settings.musicVolume
      return
    }
    this.#preview?.audio.pause()
    this.#preview = track === null ? undefined : this.#load(track)
    const preview = this.#preview
    if (track === null) return
    if (preview === undefined) {
      this.deps.onPreviewEnded()
      return
    }
    preview.audio.volume = this.#settings.musicVolume
    preview.audio.addEventListener('ended', () => {
      if (this.#preview === preview) this.deps.onPreviewEnded()
    })
    this.#start(track, preview.audio, () => {
      if (this.#preview === preview) this.deps.onPreviewEnded()
    })
  }

  #start(name: string, player: AudioLike, onError?: () => void): void {
    player.play().catch((error: unknown) => {
      this.deps.log.error(
        `Sound ${name} can't play: ${error instanceof Error ? error.message : String(error)}`,
      )
      onError?.()
    })
  }

  #url(track: Soundtrack): string | undefined {
    return track === 'custom' ? this.#settings.customTrack?.url : this.deps.trackUrl(track)
  }

  #load(track: Soundtrack): TrackPlayer | undefined {
    const url = this.#url(track)
    if (url === undefined) {
      this.deps.log.error(`Sound ${track} unavailable: no file`)
      return undefined
    }
    const audio = this.#create(track, () => url)
    return audio === undefined ? undefined : { track, url, audio }
  }

  /** The cached player for `effect`, made on first use. A missing file never stops the game. */
  #effect(effect: SoundEffect): AudioLike | undefined {
    const cached = this.#effects.get(effect)
    if (cached !== undefined) return cached
    const player = this.#create(effect, () => this.deps.effectUrl(effect))
    if (player !== undefined) this.#effects.set(effect, player)
    return player
  }

  #create(name: string, url: () => string): AudioLike | undefined {
    try {
      return this.deps.createAudio(url())
    } catch (error) {
      this.deps.log.error(
        `Sound ${name} unavailable: ${error instanceof Error ? error.message : String(error)}`,
      )
      return undefined
    }
  }
}
