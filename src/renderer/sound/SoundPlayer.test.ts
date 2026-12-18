// Port of Macpardy's SoundPlayerTests (the phase cues are in core/sound/soundCue.test.ts and the
// stored settings in core/settings/appSettings.test.ts), plus the player's own behaviour.
import { describe, expect, it } from 'vitest'
import { createLogger } from '../../core/logging/logger'
import {
  ALL_SOUND_EFFECTS,
  SOUND_FILE_EXTENSION,
  type SoundEffect,
} from '../../core/sound/soundEffect'
import { BUNDLED_SOUNDTRACKS, SOUNDTRACK_FILES } from '../../core/sound/soundtrack'
import { SOUND_URLS, SOUNDTRACK_URLS } from './soundUrls'
import { SoundPlayer, type AudioLike, type SoundSettingsView } from './SoundPlayer'

class FakeAudio implements AudioLike {
  volume = 1
  loop = false
  currentTime = 0
  paused = true
  plays = 0
  ended: (() => void) | undefined
  constructor(
    readonly url: string,
    readonly duration = 5,
  ) {}
  play(): Promise<void> {
    this.paused = false
    this.plays += 1
    return Promise.resolve()
  }
  pause(): void {
    this.paused = true
  }
  addEventListener(_type: 'ended', listener: () => void): void {
    this.ended = listener
  }
}

const DEFAULTS: SoundSettingsView = {
  effectsEnabled: true,
  musicEnabled: true,
  soundtrack: 'boardRoom',
  finalSoundtrack: 'suddenDeathFinale',
  musicVolume: 0.25,
  previewing: null,
  customTrack: null,
}

function setup(options: { readonly missing?: string } = {}) {
  const created: FakeAudio[] = []
  let previewEnded = 0
  const player = new SoundPlayer({
    createAudio: (url) => {
      if (url === options.missing) throw new Error('no file')
      const fake = new FakeAudio(url)
      created.push(fake)
      return fake
    },
    effectUrl: (effect) => `effect:${effect}`,
    trackUrl: (track) => `track:${track}`,
    onPreviewEnded: () => {
      previewEnded += 1
    },
    log: createLogger('control', { clock: { now: () => 0 }, sink: () => undefined }),
  })
  const audio = (url: string) => created.filter((each) => each.url === url).at(-1)
  const apply = (changes: Partial<SoundSettingsView>) => {
    player.apply({ ...player.settings, ...changes })
  }
  return { player, created, audio, apply, previewEnded: () => previewEnded }
}

const effect = (name: SoundEffect) => `effect:${name}`

describe('SoundPlayerTests', () => {
  // Each URL is a Vite import of a file in resources/sounds: a missing file fails the import.
  it('every sound ships in the app resources', () => {
    for (const each of ALL_SOUND_EFFECTS) {
      expect(SOUND_URLS[each], each).toContain(`${each}.${SOUND_FILE_EXTENSION}`)
    }
  })

  it('every soundtrack ships in the app resources', () => {
    for (const track of BUNDLED_SOUNDTRACKS) {
      expect(SOUNDTRACK_URLS[track], track).toContain(SOUNDTRACK_FILES[track])
    }
  })

  it('sounds are on by default', () => {
    const { player } = setup()
    expect(player.settings).toEqual(DEFAULTS)
  })

  it('preview toggles off and the board music waits for it', () => {
    const { player, audio, apply } = setup()
    player.handle({ kind: 'music', music: 'board' })
    apply({ previewing: 'retroArcade' })
    expect(audio('track:boardRoom')?.paused).toBe(true)
    expect(audio('track:retroArcade')).toMatchObject({ paused: false, loop: false, volume: 0.25 })
    apply({ previewing: null })
    expect(audio('track:retroArcade')?.paused).toBe(true)
    expect(audio('track:boardRoom')?.paused).toBe(false)
  })
})

describe('SoundPlayer', () => {
  it('plays an effect from an offset, clamped to its length', () => {
    const { player, audio } = setup()
    player.handle({ kind: 'play', effect: 'timer_warning', fromSeconds: 2.5 })
    expect(audio(effect('timer_warning'))).toMatchObject({ currentTime: 2.5, paused: false })
    player.handle({ kind: 'play', effect: 'timer_warning', fromSeconds: 99 })
    expect(audio(effect('timer_warning'))?.currentTime).toBe(5)
    player.handle({ kind: 'stop', effect: 'timer_warning' })
    expect(audio(effect('timer_warning'))?.paused).toBe(true)
  })

  it('loops the chosen soundtrack at the music volume and does not restart it', () => {
    const { player, audio } = setup()
    player.handle({ kind: 'music', music: 'board' })
    player.handle({ kind: 'music', music: 'board' })
    const music = audio('track:boardRoom')
    expect(music).toMatchObject({ loop: true, volume: 0.25, paused: false, plays: 1 })
    player.handle({ kind: 'music', music: null })
    expect(music?.paused).toBe(true)
  })

  it('switches the loop straight away when another soundtrack is chosen', () => {
    const { player, audio, apply } = setup()
    player.handle({ kind: 'music', music: 'board' })
    apply({ soundtrack: 'loungeKeys' })
    expect(audio('track:boardRoom')?.paused).toBe(true)
    expect(audio('track:loungeKeys')).toMatchObject({ loop: true, paused: false })
  })

  it('the Final question loops the Final soundtrack, switching from the board music', () => {
    const { player, audio, apply } = setup()
    player.handle({ kind: 'music', music: 'board' })
    player.handle({ kind: 'music', music: 'final' })
    expect(audio('track:boardRoom')?.paused).toBe(true)
    expect(audio('track:suddenDeathFinale')).toMatchObject({ loop: true, paused: false })
    apply({ finalSoundtrack: 'lastTally' })
    expect(audio('track:lastTally')?.paused).toBe(false)
    player.handle({ kind: 'music', music: null })
    expect(audio('track:lastTally')?.paused).toBe(true)
  })

  it('applies the music volume to the playing loop', () => {
    const { player, audio, apply } = setup()
    player.handle({ kind: 'music', music: 'board' })
    apply({ musicVolume: 0.8 })
    expect(audio('track:boardRoom')?.volume).toBe(0.8)
  })

  it('tells main when a preview ends or cannot load', () => {
    const { audio, apply, previewEnded } = setup({ missing: 'track:countdownPulse' })
    apply({ previewing: 'loungeKeys' })
    audio('track:loungeKeys')?.ended?.()
    expect(previewEnded()).toBe(1)
    apply({ previewing: 'countdownPulse' })
    expect(previewEnded()).toBe(2)
  })

  it('turning effects off stops them and keeps them silent', () => {
    const { player, audio, apply } = setup()
    player.handle({ kind: 'music', music: 'board' })
    player.play('incorrect')
    apply({ effectsEnabled: false })
    expect(audio(effect('incorrect'))?.paused).toBe(true)
    expect(audio('track:boardRoom')?.paused).toBe(false)
    player.play('daily_double')
    expect(audio(effect('daily_double'))).toBeUndefined()
  })

  it('the music switch stops and restarts the board music', () => {
    const { player, audio, apply } = setup()
    apply({ musicEnabled: false })
    player.handle({ kind: 'music', music: 'board' })
    expect(audio('track:boardRoom')).toBeUndefined()
    apply({ musicEnabled: true })
    expect(audio('track:boardRoom')?.paused).toBe(false)
  })

  it('stopAll stops everything and forgets the music', () => {
    const { player, created, audio, apply } = setup()
    player.handle({ kind: 'music', music: 'board' })
    player.play('incorrect')
    player.handle({ kind: 'stopAll' })
    expect(created.every((each) => each.paused)).toBe(true)
    apply({ musicEnabled: false })
    apply({ musicEnabled: true })
    expect(audio('track:boardRoom')?.paused).toBe(true)
  })

  it("plays the host's own track and reloads it when it is replaced", () => {
    const { player, audio, apply } = setup()
    player.handle({ kind: 'music', music: 'board' })
    apply({
      soundtrack: 'custom',
      customTrack: { name: 'a.mp3', url: 'openpardy-music://custom/1' },
    })
    expect(audio('openpardy-music://custom/1')).toMatchObject({ loop: true, paused: false })
    apply({ customTrack: { name: 'b.mp3', url: 'openpardy-music://custom/2' } })
    expect(audio('openpardy-music://custom/1')?.paused).toBe(true)
    expect(audio('openpardy-music://custom/2')?.paused).toBe(false)
  })

  it('a custom preview with no file ends at once', () => {
    const { apply, previewEnded } = setup()
    apply({ previewing: 'custom' })
    expect(previewEnded()).toBe(1)
  })

  it('skips a sound that cannot load', () => {
    const { player } = setup({ missing: effect('incorrect') })
    expect(() => {
      player.play('incorrect')
    }).not.toThrow()
  })
})
