// Port of the game cases of Macpardy's AppSettingsTests.
import { describe, expect, it } from 'vitest'
import { TEAM_MAX_COUNT } from '../model/team'
import {
  buzzerSettings,
  clampFinalTimerSeconds,
  clampPort,
  clampQuestionTimerSeconds,
  clampResponseSeconds,
  displaySettings,
  gameSettings,
  shouldAnimate,
  soundSettings,
  parseExternalServerURL,
  SettingsKey,
  TEAM_COUNT_RANGE,
} from './appSettings'

function storeWith(values: Record<string, unknown>) {
  const stored = new Map(Object.entries(values))
  return gameSettings((key) => stored.get(key))
}

describe('AppSettingsTests (game)', () => {
  it('missing keys fall back to defaults', () => {
    const settings = storeWith({})
    expect(settings.questionTimerSeconds()).toBe(15)
    expect(settings.finalTimerSeconds()).toBe(30)
    expect(settings.responseSeconds()).toBe(5)
    expect(settings.defaultTeamCount()).toBe(3)
    expect(settings.customTeamName(0)).toBeUndefined()
  })

  it('timer clamps to range and steps', () => {
    expect(clampQuestionTimerSeconds(1)).toBe(5)
    expect(clampQuestionTimerSeconds(200)).toBe(60)
    expect(clampQuestionTimerSeconds(22)).toBe(20)
    expect(clampQuestionTimerSeconds(23)).toBe(25)
    expect(storeWith({ [SettingsKey.questionTimerSeconds]: 999 }).questionTimerSeconds()).toBe(60)
  })

  it('final timer clamps to range and steps', () => {
    expect(clampFinalTimerSeconds(1)).toBe(5)
    expect(clampFinalTimerSeconds(200)).toBe(60)
    expect(clampFinalTimerSeconds(22)).toBe(20)
    expect(clampFinalTimerSeconds(23)).toBe(25)
    expect(storeWith({ [SettingsKey.finalTimerSeconds]: 45 }).finalTimerSeconds()).toBe(45)
    expect(storeWith({ [SettingsKey.finalTimerSeconds]: 999 }).finalTimerSeconds()).toBe(60)
    expect(storeWith({ [SettingsKey.finalTimerSeconds]: 0 }).finalTimerSeconds()).toBe(5)
  })

  it('final timer is independent of the question timer', () => {
    const settings = storeWith({ [SettingsKey.questionTimerSeconds]: 10 })
    expect(settings.questionTimerSeconds()).toBe(10)
    expect(settings.finalTimerSeconds()).toBe(30)
  })

  it('response seconds clamp', () => {
    expect(clampResponseSeconds(0)).toBe(3)
    expect(clampResponseSeconds(99)).toBe(30)
    expect(storeWith({ [SettingsKey.responseSeconds]: 10 }).responseSeconds()).toBe(10)
  })

  it('team count clamps to max', () => {
    expect(TEAM_COUNT_RANGE.max).toBe(TEAM_MAX_COUNT)
    expect(storeWith({ [SettingsKey.defaultTeamCount]: 0 }).defaultTeamCount()).toBe(1)
    expect(storeWith({ [SettingsKey.defaultTeamCount]: 50 }).defaultTeamCount()).toBe(
      TEAM_MAX_COUNT,
    )
  })

  it('default new teams supports six from settings', () => {
    expect(storeWith({ [SettingsKey.defaultTeamCount]: 6 }).defaultTeamCount()).toBe(6)
  })

  it('team names are trimmed, capped and empty means default', () => {
    const settings = storeWith({
      [`${SettingsKey.teamNamePrefix}0`]: '  Cats  ',
      [`${SettingsKey.teamNamePrefix}1`]: '   ',
      [`${SettingsKey.teamNamePrefix}2`]: 'x'.repeat(150),
    })
    expect(settings.customTeamName(0)).toBe('Cats')
    expect(settings.customTeamName(1)).toBeUndefined()
    expect(settings.customTeamName(2)?.length).toBe(100)
  })

  it('ignores stored values of the wrong type', () => {
    const settings = storeWith({
      [SettingsKey.questionTimerSeconds]: '30',
      [SettingsKey.finalTimerSeconds]: 42.5,
      [SettingsKey.responseSeconds]: 7.5,
      [`${SettingsKey.teamNamePrefix}0`]: 42,
    })
    expect(settings.questionTimerSeconds()).toBe(15)
    expect(settings.finalTimerSeconds()).toBe(30)
    expect(settings.responseSeconds()).toBe(5)
    expect(settings.customTeamName(0)).toBeUndefined()
  })
})

describe('AppSettingsTests (buzzers)', () => {
  const buzzersWith = (values: Record<string, unknown>) => {
    const stored = new Map(Object.entries(values))
    return buzzerSettings((key) => stored.get(key))
  }

  it('defaults to port 8472, built-in server, buzzers on', () => {
    const settings = buzzersWith({})
    expect(settings.port()).toBe(8472)
    expect(settings.serverMode()).toBe('builtIn')
    expect(settings.enabled()).toBe(true)
    expect(settings.externalServerURLText()).toBe('')
  })

  it('clamps the port to the unprivileged range', () => {
    expect(clampPort(80)).toBe(1024)
    expect(clampPort(70000)).toBe(65535)
    expect(buzzersWith({ [SettingsKey.buzzerPort]: 9000 }).port()).toBe(9000)
    expect(buzzersWith({ [SettingsKey.buzzerPort]: 80 }).port()).toBe(1024)
    expect(buzzersWith({ [SettingsKey.buzzerPort]: 'x' }).port()).toBe(8472)
  })

  it('defaults buzzers on and lets them be turned off', () => {
    expect(buzzersWith({ [SettingsKey.buzzersEnabled]: false }).enabled()).toBe(false)
    expect(buzzersWith({ [SettingsKey.buzzersEnabled]: 'no' }).enabled()).toBe(true)
  })

  it('reads the server mode and falls back to built-in', () => {
    expect(buzzersWith({ [SettingsKey.buzzerServerMode]: 'external' }).serverMode()).toBe(
      'external',
    )
    expect(buzzersWith({ [SettingsKey.buzzerServerMode]: 'nonsense' }).serverMode()).toBe('builtIn')
  })

  // Port of AppSettingsTests.testExternalServerURLRequiresEncryptionExceptOnLoopback.
  it('requires an encrypted server address except on loopback', () => {
    const url = (text: string) => parseExternalServerURL(text)?.url
    expect(url('https://buzz.example.org')).toBe('https://buzz.example.org')
    expect(url('  buzz.example.org/ ')).toBe('https://buzz.example.org')
    expect(url('wss://buzz.example.org/a/')).toBe('https://buzz.example.org/a')
    expect(url('http://localhost:8472')).toBe('http://localhost:8472')
    expect(url('http://127.0.0.1:8472')).toBe('http://127.0.0.1:8472')
    expect(url('ws://[::1]:8472')).toBe('http://[::1]:8472')
    expect(url('http://game.localhost')).toBe('http://game.localhost')
    expect(url('HTTPS://Buzz.Example.org:8443/Sub')).toBe('https://buzz.example.org:8443/Sub')

    expect(url('http://buzz.example.org')).toBeUndefined()
    expect(url('ftp://buzz.example.org')).toBeUndefined()
    expect(url('https://user:pw@buzz.example.org')).toBeUndefined()
    expect(url('https://buzz.example.org?x=1')).toBeUndefined()
    expect(url('https://buzz.example.org#top')).toBeUndefined()
    expect(url('')).toBeUndefined()
    expect(url('https://')).toBeUndefined()
    expect(url('https://buzz example.org')).toBeUndefined()
    expect(url('https://buzz.example.org:99999')).toBeUndefined()
  })

  it('reads the stored server address and its host', () => {
    const settings = buzzersWith({ [SettingsKey.externalServerURL]: 'buzz.example.org/game/' })
    expect(settings.externalServerAddress()).toEqual({
      url: 'https://buzz.example.org/game',
      host: 'buzz.example.org',
    })
    expect(buzzersWith({}).externalServerAddress()).toBeUndefined()
  })
})

describe('AppSettingsTests (display)', () => {
  const displayWith = (values: Record<string, unknown>) => {
    const stored = new Map(Object.entries(values))
    return displaySettings((key) => stored.get(key))
  }

  it('animations default on and can be turned off', () => {
    expect(displayWith({}).animationsEnabled()).toBe(true)
    expect(displayWith({ [SettingsKey.animationsEnabled]: false }).animationsEnabled()).toBe(false)
    expect(displayWith({ [SettingsKey.animationsEnabled]: 0 }).animationsEnabled()).toBe(true)
  })

  it('reduce motion overrides the animations setting', () => {
    expect(shouldAnimate(true, false)).toBe(true)
    expect(shouldAnimate(true, true)).toBe(false)
    expect(shouldAnimate(false, false)).toBe(false)
  })
})

// Port of SoundPlayerTests.testSoundsAreOnByDefault / testSwitchesAreRemembered (the switches'
// storage; the player itself is tested in renderer/sound).
describe('SoundPlayerTests (switches)', () => {
  const soundWith = (values: Record<string, unknown>) => {
    const stored = new Map(Object.entries(values))
    return soundSettings((key) => stored.get(key))
  }

  it('sounds are on by default', () => {
    expect(soundWith({}).effectsEnabled()).toBe(true)
    expect(soundWith({}).musicEnabled()).toBe(true)
  })

  it('switches are remembered under the Macpardy keys', () => {
    const settings = soundWith({ 'sound.effectsEnabled': false, 'sound.musicEnabled': false })
    expect(settings.effectsEnabled()).toBe(false)
    expect(settings.musicEnabled()).toBe(false)
  })

  it('soundtrack and volume defaults', () => {
    expect(soundWith({}).soundtrack(false)).toBe('boardRoom')
    expect(soundWith({}).musicVolume()).toBe(0.25)
  })

  it('soundtrack and volume are remembered under the Macpardy keys', () => {
    const settings = soundWith({ 'sound.soundtrack': 'retroArcade', 'sound.musicVolume': 0.6 })
    expect(settings.soundtrack(false)).toBe('retroArcade')
    expect(settings.musicVolume()).toBe(0.6)
  })

  it('an unknown stored soundtrack falls back to the default', () => {
    expect(soundWith({ 'sound.soundtrack': 'notATrack' }).soundtrack(false)).toBe('boardRoom')
    expect(soundWith({ 'sound.soundtrack': 3 }).soundtrack(false)).toBe('boardRoom')
  })

  it('a chosen custom track with no file falls back to the default', () => {
    expect(soundWith({ 'sound.soundtrack': 'custom' }).soundtrack(false)).toBe('boardRoom')
    expect(soundWith({ 'sound.soundtrack': 'custom' }).soundtrack(true)).toBe('custom')
  })

  it('the Final soundtrack defaults to Sudden Death Finale and is remembered', () => {
    expect(soundWith({}).finalSoundtrack(false)).toBe('suddenDeathFinale')
    expect(soundWith({ 'sound.finalSoundtrack': 'lastTally' }).finalSoundtrack(false)).toBe(
      'lastTally',
    )
  })

  it('stored tracks from the wrong list fall back', () => {
    expect(soundWith({ 'sound.soundtrack': 'lastTally' }).soundtrack(false)).toBe('boardRoom')
    expect(soundWith({ 'sound.finalSoundtrack': 'loungeKeys' }).finalSoundtrack(false)).toBe(
      'suddenDeathFinale',
    )
  })

  it('a chosen custom Final track with no file falls back', () => {
    const settings = soundWith({ 'sound.finalSoundtrack': 'custom' })
    expect(settings.finalSoundtrack(false)).toBe('suddenDeathFinale')
    expect(settings.finalSoundtrack(true)).toBe('custom')
  })

  it('a stored volume is clamped to 0…1', () => {
    expect(soundWith({ 'sound.musicVolume': 4 }).musicVolume()).toBe(1)
    expect(soundWith({ 'sound.musicVolume': -1 }).musicVolume()).toBe(0)
    expect(soundWith({ 'sound.musicVolume': 'loud' }).musicVolume()).toBe(0.25)
  })
})
