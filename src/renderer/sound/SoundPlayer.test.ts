// Port of Macpardy's SoundPlayerTests (the phase cues are in core/sound/soundCue.test.ts and the
// stored switches in core/settings/appSettings.test.ts), plus the player's own behaviour.
import { describe, expect, it } from 'vitest'
import { createLogger } from '../../core/logging/logger'
import {
  ALL_SOUND_EFFECTS,
  SOUND_FILE_EXTENSION,
  type SoundEffect,
} from '../../core/sound/soundEffect'
import { SOUND_URLS } from './soundUrls'
import { SoundPlayer, type AudioLike } from './SoundPlayer'

class FakeAudio implements AudioLike {
  volume = 1
  loop = false
  currentTime = 0
  paused = true
  plays = 0
  constructor(readonly duration = 5) {}
  play(): Promise<void> {
    this.paused = false
    this.plays += 1
    return Promise.resolve()
  }
  pause(): void {
    this.paused = true
  }
}

function setup(options: { readonly missing?: SoundEffect } = {}) {
  const audio = new Map<SoundEffect, FakeAudio>()
  const player = new SoundPlayer({
    createAudio: (effect) => {
      if (effect === options.missing) throw new Error('no file')
      const fake = new FakeAudio()
      audio.set(effect, fake)
      return fake
    },
    log: createLogger('control', { clock: { now: () => 0 }, sink: () => undefined }),
  })
  return { player, audio }
}

describe('SoundPlayerTests', () => {
  // Each URL is a Vite import of resources/sounds/<effect>.wav: a missing file fails the import.
  it('every sound ships in the app resources', () => {
    for (const effect of ALL_SOUND_EFFECTS) {
      expect(SOUND_URLS[effect], effect).toContain(`${effect}.${SOUND_FILE_EXTENSION}`)
    }
  })

  it('sounds are on by default', () => {
    const { player } = setup()
    expect(player.effectsEnabled).toBe(true)
    expect(player.musicEnabled).toBe(true)
  })
})

describe('SoundPlayer', () => {
  it('plays an effect from an offset, clamped to its length', () => {
    const { player, audio } = setup()
    player.handle({ kind: 'play', effect: 'timer_warning', fromSeconds: 2.5 })
    expect(audio.get('timer_warning')).toMatchObject({ currentTime: 2.5, paused: false })
    player.handle({ kind: 'play', effect: 'timer_warning', fromSeconds: 99 })
    expect(audio.get('timer_warning')?.currentTime).toBe(5)
    player.handle({ kind: 'stop', effect: 'timer_warning' })
    expect(audio.get('timer_warning')?.paused).toBe(true)
  })

  it('loops the music quietly and does not restart it while it plays', () => {
    const { player, audio } = setup()
    player.handle({ kind: 'music', on: true })
    player.handle({ kind: 'music', on: true })
    const music = audio.get('background_music')
    expect(music).toMatchObject({ loop: true, volume: 0.25, paused: false, plays: 1 })
    player.handle({ kind: 'music', on: false })
    expect(music?.paused).toBe(true)
  })

  it('never plays music as an effect', () => {
    const { player, audio } = setup()
    player.play('background_music')
    expect(audio.has('background_music')).toBe(false)
  })

  it('turning effects off stops them and keeps them silent', () => {
    const { player, audio } = setup()
    player.handle({ kind: 'music', on: true })
    player.play('incorrect')
    player.setSwitches({ effectsEnabled: false, musicEnabled: true })
    expect(audio.get('incorrect')?.paused).toBe(true)
    expect(audio.get('background_music')?.paused).toBe(false)
    player.play('daily_double')
    expect(audio.has('daily_double')).toBe(false)
  })

  it('the music switch stops and restarts the board music', () => {
    const { player, audio } = setup()
    player.setSwitches({ effectsEnabled: true, musicEnabled: false })
    player.handle({ kind: 'music', on: true })
    expect(audio.has('background_music')).toBe(false)
    player.setSwitches({ effectsEnabled: true, musicEnabled: true })
    expect(audio.get('background_music')?.paused).toBe(false)
  })

  it('stopAll stops everything and forgets the music', () => {
    const { player, audio } = setup()
    player.handle({ kind: 'music', on: true })
    player.play('incorrect')
    player.handle({ kind: 'stopAll' })
    expect([...audio.values()].every((each) => each.paused)).toBe(true)
    player.setSwitches({ effectsEnabled: true, musicEnabled: false })
    player.setSwitches({ effectsEnabled: true, musicEnabled: true })
    expect(audio.get('background_music')?.paused).toBe(true)
  })

  it('skips a sound that cannot load', () => {
    const { player } = setup({ missing: 'incorrect' })
    expect(() => {
      player.play('incorrect')
    }).not.toThrow()
  })
})
