import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CustomTrackStore, NotAudioError } from './CustomTrackStore'

const MP3 = Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 1, 2, 3])

async function setup() {
  const baseDirectory = await mkdtemp(path.join(tmpdir(), 'openpardy-music-'))
  const sources = await mkdtemp(path.join(tmpdir(), 'openpardy-music-src-'))
  const source = async (name: string, bytes: Buffer = MP3) => {
    const file = path.join(sources, name)
    await writeFile(file, bytes)
    return file
  }
  return { baseDirectory, source, store: await CustomTrackStore.open({ baseDirectory }) }
}

// Port of Macpardy SoundPlayerTests' custom-track cases (the storage part).
describe('CustomTrackStore', () => {
  it('importing a track copies it and finds it again after a relaunch', async () => {
    const { baseDirectory, source, store } = await setup()
    expect(store.fileName).toBeUndefined()
    await store.import(await source('party.mp3'))
    expect(store.fileName).toBe('party.mp3')
    expect(await readFile(store.filePath ?? '')).toEqual(MP3)
    const reopened = await CustomTrackStore.open({ baseDirectory })
    expect(reopened.fileName).toBe('party.mp3')
  })

  it('importing again replaces the track and bumps the revision', async () => {
    const { baseDirectory, source, store } = await setup()
    await store.import(await source('one.mp3'))
    const revision = store.revision
    await store.import(await source('two.mp3'))
    expect(store.fileName).toBe('two.mp3')
    expect(store.revision).toBeGreaterThan(revision)
    expect(await readdir(path.join(baseDirectory, 'Music'))).toEqual(['two.mp3'])
  })

  it('a file that is not audio is refused and the old track stays', async () => {
    const { source, store } = await setup()
    await store.import(await source('one.mp3'))
    await expect(store.import(await source('notes.mp3', Buffer.from('%PDF-1.7')))).rejects.toThrow(
      NotAudioError,
    )
    expect(store.fileName).toBe('one.mp3')
  })

  it('picking the kept copy itself keeps it', async () => {
    const { store, source } = await setup()
    await store.import(await source('one.mp3'))
    await store.import(store.filePath ?? '')
    expect(await readFile(store.filePath ?? '')).toEqual(MP3)
  })

  it('removing deletes the copy', async () => {
    const { baseDirectory, source, store } = await setup()
    await store.import(await source('one.mp3'))
    await store.remove()
    expect(store.fileName).toBeUndefined()
    expect((await CustomTrackStore.open({ baseDirectory })).fileName).toBeUndefined()
  })
})
