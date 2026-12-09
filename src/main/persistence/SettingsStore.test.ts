import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SettingsKey } from '../../core/settings/appSettings'
import { SETTINGS_FILE_NAME, SettingsStore } from './SettingsStore'

let directory: string

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'openpardy-settings-'))
})

afterEach(async () => {
  await rm(directory, { recursive: true, force: true })
})

describe('SettingsStore', () => {
  it('starts with defaults when there is no file', async () => {
    const store = await SettingsStore.open({ baseDirectory: directory })
    expect(store.get(SettingsKey.walkthroughSeen)).toBeUndefined()
    expect(store.gameSettings().questionTimerSeconds()).toBe(15)
  })

  it('persists values under their dotted keys', async () => {
    const store = await SettingsStore.open({ baseDirectory: directory })
    await store.set(SettingsKey.walkthroughSeen, true)
    await store.set(SettingsKey.questionTimerSeconds, 30)
    const text = await readFile(path.join(directory, SETTINGS_FILE_NAME), 'utf8')
    expect(JSON.parse(text)).toEqual({
      'settings.general.walkthroughSeen': true,
      'settings.game.questionTimerSeconds': 30,
    })
    const reopened = await SettingsStore.open({ baseDirectory: directory })
    expect(reopened.get(SettingsKey.walkthroughSeen)).toBe(true)
    expect(reopened.gameSettings().questionTimerSeconds()).toBe(30)
  })

  it('clamps stored values through the core settings', async () => {
    await writeFile(
      path.join(directory, SETTINGS_FILE_NAME),
      JSON.stringify({ [SettingsKey.questionTimerSeconds]: 500, [SettingsKey.responseSeconds]: 1 }),
    )
    const settings = (await SettingsStore.open({ baseDirectory: directory })).gameSettings()
    expect(settings.questionTimerSeconds()).toBe(60)
    expect(settings.responseSeconds()).toBe(3)
  })

  it('ignores an unreadable file and non-scalar values', async () => {
    await writeFile(path.join(directory, SETTINGS_FILE_NAME), '{ nope')
    expect((await SettingsStore.open({ baseDirectory: directory })).get('x')).toBeUndefined()
    await writeFile(path.join(directory, SETTINGS_FILE_NAME), JSON.stringify({ a: { b: 1 }, c: 2 }))
    const store = await SettingsStore.open({ baseDirectory: directory })
    expect(store.get('a')).toBeUndefined()
    expect(store.get('c')).toBe(2)
  })

  it('tells listeners which key changed, once per change', async () => {
    const store = await SettingsStore.open({ baseDirectory: directory })
    const keys: string[] = []
    store.onChange((key) => keys.push(key))
    await store.set(SettingsKey.buzzersEnabled, false)
    await store.set(SettingsKey.buzzersEnabled, false)
    expect(keys).toEqual([SettingsKey.buzzersEnabled])
    expect(store.buzzerSettings().enabled()).toBe(false)
  })
})
