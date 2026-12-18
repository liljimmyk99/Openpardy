import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { captureLogsAsync } from '../../core/logging/captureLogs'
import type { SettingsView } from '../../shared/ipc'
import { AppLogger } from '../logging/AppLogger'
import { InMemoryHostTokenStore } from '../persistence/HostTokenStore'
import { SettingsStore } from '../persistence/SettingsStore'
import { CustomTrackStore, NotAudioError } from '../sound/CustomTrackStore'
import { SettingsHost } from './SettingsHost'

const MP3 = Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0])

async function setup() {
  const baseDirectory = await mkdtemp(path.join(tmpdir(), 'openpardy-settings-'))
  const settings = await SettingsStore.open({ baseDirectory })
  const tokenStore = new InMemoryHostTokenStore()
  const customTrack = await CustomTrackStore.open({ baseDirectory })
  /** What the fake file picker returns next. */
  const picker: { next: string | undefined } = { next: undefined }
  const failures: unknown[] = []
  const host = new SettingsHost({
    settings,
    tokenStore,
    customTrack,
    pickAudioFile: () => Promise.resolve(picker.next),
    addTrackFailed: (error) => failures.push(error),
    log: AppLogger.control,
  })
  const views: SettingsView[] = []
  host.subscribe((view) => views.push(view))
  const audioFile = async (name: string, bytes: Buffer = MP3) => {
    const file = path.join(baseDirectory, name)
    await writeFile(file, bytes)
    return file
  }
  return { baseDirectory, settings, tokenStore, host, views, picker, failures, audioFile }
}

describe('SettingsHost', () => {
  it('starts from the defaults', async () => {
    const { host } = await setup()
    expect(host.view().buzzers).toEqual({
      enabled: true,
      port: 8472,
      portRange: { min: 1024, max: 65535 },
      serverMode: 'builtIn',
      externalServerURL: '',
      externalServerURLValid: false,
      hasSavedToken: false,
      canSaveToken: true,
    })
  })

  it('clamps the port and tells subscribers', async () => {
    const { host, views } = await setup()
    await host.dispatch({ type: 'setBuzzerPort', port: 80 })
    expect(host.view().buzzers.port).toBe(1024)
    expect(views.at(-1)?.buzzers.port).toBe(1024)
  })

  it('stores the trimmed address and whether it is usable', async () => {
    const { host } = await setup()
    await host.dispatch({ type: 'setExternalServerURL', url: '  http://buzz.example.org ' })
    expect(host.view().buzzers).toMatchObject({
      externalServerURL: 'http://buzz.example.org',
      externalServerURLValid: false,
    })
    await host.dispatch({ type: 'setExternalServerURL', url: 'buzz.example.org' })
    expect(host.view().buzzers.externalServerURLValid).toBe(true)
  })

  it('saves and removes the token without ever putting it in the view', async () => {
    const { host, tokenStore, views } = await setup()
    await host.dispatch({ type: 'setHostToken', token: 'view-secret-token' })
    expect(tokenStore.token()).toBe('view-secret-token')
    expect(host.view().buzzers.hasSavedToken).toBe(true)
    expect(JSON.stringify(views)).not.toContain('view-secret-token')
    await host.dispatch({ type: 'removeHostToken' })
    expect(host.view().buzzers.hasSavedToken).toBe(false)
  })

  // Port of SettingsChangeLogTests.testChangedSettingsAreLoggedOldToNew.
  it('logs each changed setting old to new, and nothing for an unchanged one', async () => {
    const { host } = await setup()
    const log = await captureLogsAsync(async () => {
      await host.dispatch({ type: 'setQuestionTimerSeconds', seconds: 20 })
      await host.dispatch({ type: 'setBuzzersEnabled', enabled: false })
      await host.dispatch({ type: 'setBuzzersEnabled', enabled: false })
    })
    expect(log.messages.filter((message) => message.startsWith('state: AppSettings.'))).toEqual([
      'state: AppSettings.questionTimerSeconds: 15 → 20',
      'state: AppSettings.buzzersEnabled: true → false',
    ])
  })

  // Port of AppSettingsTests.testSettingsChangeLogShowsTheHostButNeverTheToken.
  it('logs the server host and mode but never the token or the address path', async () => {
    const { host } = await setup()
    const log = await captureLogsAsync(async () => {
      await host.dispatch({ type: 'setBuzzerServerMode', mode: 'external' })
      await host.dispatch({
        type: 'setExternalServerURL',
        url: 'https://buzz.example.org/secret-path',
      })
      await host.dispatch({ type: 'setHostToken', token: 'a-very-secret-token' })
    })
    expect(log.messages).toContain("state: AppSettings.buzzerServerMode: 'builtIn' → 'external'")
    expect(log.messages).toContain(
      "state: AppSettings.externalServerHost: 'none' → 'buzz.example.org'",
    )
    expect(log.messages.some((message) => message.includes('secret'))).toBe(false)
  })

  it('starts the game, display and sound panes from the defaults', async () => {
    const { host } = await setup()
    const view = host.view()
    expect(view.sound).toMatchObject({ effectsEnabled: true, musicEnabled: true })
    expect(view.display).toEqual({ animationsEnabled: true })
    expect(view.game).toMatchObject({
      questionTimerSeconds: 15,
      questionTimerRange: { min: 5, max: 60, step: 5 },
      finalTimerSeconds: 30,
      finalTimerRange: { min: 5, max: 60, step: 5 },
      responseSeconds: 5,
      defaultTeamCount: 3,
      teamNames: ['', '', '', '', '', ''],
    })
  })

  it('clamps game values and persists them', async () => {
    const { host, baseDirectory } = await setup()
    await host.dispatch({ type: 'setQuestionTimerSeconds', seconds: 23 })
    await host.dispatch({ type: 'setResponseSeconds', seconds: 99 })
    await host.dispatch({ type: 'setDefaultTeamCount', count: 0 })
    await host.dispatch({ type: 'setTeamName', index: 1, name: '  Cats  ' })
    expect(host.view().game).toMatchObject({
      questionTimerSeconds: 25,
      responseSeconds: 30,
      defaultTeamCount: 1,
      teamNames: ['', 'Cats', '', '', '', ''],
    })
    const reopened = await SettingsStore.open({ baseDirectory })
    expect(reopened.gameSettings().questionTimerSeconds()).toBe(25)
    expect(reopened.gameSettings().customTeamName(1)).toBe('Cats')
  })

  it('clamps, stores, logs and sends the Final Openpardy timer', async () => {
    const { host, views, baseDirectory } = await setup()
    const before = views.length
    const log = await captureLogsAsync(async () => {
      await host.dispatch({ type: 'setFinalTimerSeconds', seconds: 23 })
    })
    expect(log.messages).toContain('state: AppSettings.finalTimerSeconds: 30 → 25')
    expect(views.length).toBeGreaterThan(before)
    expect(views.at(-1)?.game.finalTimerSeconds).toBe(25)
    expect(host.view().game.questionTimerSeconds).toBe(15)
    await host.dispatch({ type: 'setFinalTimerSeconds', seconds: 500 })
    expect(host.view().game.finalTimerSeconds).toBe(60)
    const reopened = await SettingsStore.open({ baseDirectory })
    expect(reopened.gameSettings().finalTimerSeconds()).toBe(60)
  })

  it('stores the sound and animation switches', async () => {
    const { host, views } = await setup()
    await host.dispatch({ type: 'setSoundEffectsEnabled', enabled: false })
    await host.dispatch({ type: 'setMusicEnabled', enabled: false })
    await host.dispatch({ type: 'setAnimationsEnabled', enabled: false })
    expect(views.at(-1)?.sound).toMatchObject({ effectsEnabled: false, musicEnabled: false })
    expect(views.at(-1)?.display.animationsEnabled).toBe(false)
  })

  it('stores the soundtrack and the volume in whole percents', async () => {
    const { host, baseDirectory } = await setup()
    expect(host.view().sound).toEqual({
      effectsEnabled: true,
      musicEnabled: true,
      soundtrack: 'boardRoom',
      finalSoundtrack: 'suddenDeathFinale',
      musicVolume: 0.25,
      previewing: null,
      customTrack: null,
    })
    await host.dispatch({ type: 'setSoundtrack', track: 'loungeKeys' })
    await host.dispatch({ type: 'setMusicVolume', volume: 0.4567, done: true })
    const reopened = await SettingsStore.open({ baseDirectory })
    expect(reopened.soundSettings().soundtrack(false)).toBe('loungeKeys')
    expect(reopened.soundSettings().musicVolume()).toBe(0.46)
  })

  it('adding an audio file copies it, chooses it and serves it', async () => {
    const { host, picker, audioFile } = await setup()
    picker.next = await audioFile('party mix.mp3')
    await host.dispatch({ type: 'addCustomTrack' })
    expect(host.view().sound.soundtrack).toBe('custom')
    expect(host.view().sound.customTrack).toEqual({
      name: 'party mix.mp3',
      url: expect.stringMatching(/^openpardy-music:\/\/custom\/\d+$/) as string,
    })
  })

  it('a cancelled picker changes nothing; a non-audio file is refused', async () => {
    const { host, picker, failures, audioFile } = await setup()
    await host.dispatch({ type: 'addCustomTrack' })
    picker.next = await audioFile('notes.pdf', Buffer.from('%PDF-1.7'))
    await host.dispatch({ type: 'addCustomTrack' })
    expect(failures).toEqual([expect.any(NotAudioError)])
    expect(host.view().sound).toMatchObject({ soundtrack: 'boardRoom', customTrack: null })
  })

  it('stores the Final soundtrack and refuses tracks from the wrong list', async () => {
    const { host, baseDirectory } = await setup()
    await host.dispatch({ type: 'setFinalSoundtrack', track: 'lastTally' })
    await host.dispatch({ type: 'setFinalSoundtrack', track: 'loungeKeys' })
    await host.dispatch({ type: 'setSoundtrack', track: 'lastTally' })
    const reopened = await SettingsStore.open({ baseDirectory })
    expect(reopened.soundSettings().finalSoundtrack(false)).toBe('lastTally')
    expect(reopened.soundSettings().soundtrack(false)).toBe('boardRoom')
  })

  it('removing the chosen track falls back to the default', async () => {
    const { host, picker, audioFile } = await setup()
    picker.next = await audioFile('one.mp3')
    await host.dispatch({ type: 'addCustomTrack' })
    await host.dispatch({ type: 'setFinalSoundtrack', track: 'custom' })
    expect(host.view().sound.finalSoundtrack).toBe('custom')
    await host.dispatch({ type: 'togglePreview', track: 'custom' })
    await host.dispatch({ type: 'removeCustomTrack' })
    expect(host.view().sound).toMatchObject({
      soundtrack: 'boardRoom',
      finalSoundtrack: 'suddenDeathFinale',
      customTrack: null,
      previewing: null,
    })
    await host.dispatch({ type: 'setSoundtrack', track: 'custom' })
    expect(host.view().sound.soundtrack).toBe('boardRoom')
  })

  it('never logs the picked file beyond its name', async () => {
    const { host, picker, audioFile, baseDirectory } = await setup()
    picker.next = await audioFile('secret.mp3')
    const log = await captureLogsAsync(() => host.dispatch({ type: 'addCustomTrack' }))
    expect(log.messages.join('\n')).not.toContain(baseDirectory)
    expect(log.messages).toContain('nav: Soundtrack file picked: secret.mp3')
  })

  it('follows a volume drag, but stores and logs it only on release', async () => {
    const { host, baseDirectory } = await setup()
    const log = await captureLogsAsync(async () => {
      await host.dispatch({ type: 'setMusicVolume', volume: 0.3, done: false })
      expect(host.view().sound.musicVolume).toBe(0.3)
      expect((await SettingsStore.open({ baseDirectory })).soundSettings().musicVolume()).toBe(0.25)
      await host.dispatch({ type: 'setMusicVolume', volume: 0.5, done: true })
    })
    expect(host.view().sound.musicVolume).toBe(0.5)
    expect(log.messages.filter((line) => line.includes('musicVolume'))).toEqual([
      'state: SoundPlayer.musicVolume: 50%',
      'state: Setting sound.musicVolume changed',
    ])
  })

  it('toggles a preview, which stops on request', async () => {
    const { host } = await setup()
    await host.dispatch({ type: 'togglePreview', track: 'retroArcade' })
    expect(host.view().sound.previewing).toBe('retroArcade')
    await host.dispatch({ type: 'togglePreview', track: 'loungeKeys' })
    expect(host.view().sound.previewing).toBe('loungeKeys')
    await host.dispatch({ type: 'togglePreview', track: 'loungeKeys' })
    expect(host.view().sound.previewing).toBeNull()
    await host.dispatch({ type: 'togglePreview', track: 'boardRoom' })
    host.stopPreview()
    expect(host.view().sound.previewing).toBeNull()
  })

  it('logs every change as old → new, and team names by length only', async () => {
    const { host } = await setup()
    const log = await captureLogsAsync(async () => {
      await host.dispatch({ type: 'setQuestionTimerSeconds', seconds: 30 })
      await host.dispatch({ type: 'setAnimationsEnabled', enabled: false })
      await host.dispatch({ type: 'setTeamName', index: 0, name: 'Secret Squirrels' })
    })
    expect(log.messages).toContain('state: AppSettings.questionTimerSeconds: 15 → 30')
    expect(log.messages).toContain('state: AppSettings.animationsEnabled: true → false')
    expect(log.messages.some((message) => message.includes('Squirrels'))).toBe(false)
  })
})
