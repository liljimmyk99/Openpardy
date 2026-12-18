// The host's own soundtrack file (Macpardy `SoundPlayer.importCustomTrack` / `removeCustomTrack`):
// one audio file copied into `<baseDirectory>/Music`, so it plays on later launches wherever
// the original went. Adding another replaces it. Work is serialized, as the Swift actor was.

import { copyFile, mkdir, open, readdir, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { AUDIO_SNIFF_LENGTH, isPlayableAudio } from '../../core/sound/audioSniff'
import { SerialQueue } from '../util/SerialQueue'

export class NotAudioError extends Error {
  constructor() {
    super('This file isn’t an audio file Openpardy can play.')
    this.name = 'NotAudioError'
  }
}

export class CustomTrackStore {
  readonly #queue = new SerialQueue()
  readonly #directory: string
  readonly #staging: string
  #fileName: string | undefined
  /** Goes up on every change, so a page reloads a replaced file. */
  #revision = 0

  private constructor(baseDirectory: string, fileName: string | undefined) {
    this.#directory = path.join(baseDirectory, 'Music')
    this.#staging = path.join(baseDirectory, 'Music-incoming')
    this.#fileName = fileName
  }

  /** Finds the kept track in `baseDirectory` (`userData` in the app, a temp dir in tests). */
  static async open({ baseDirectory }: { baseDirectory: string }): Promise<CustomTrackStore> {
    const names = await readdir(path.join(baseDirectory, 'Music')).catch(() => [])
    const fileName = names.find((name) => !name.startsWith('.'))
    return new CustomTrackStore(baseDirectory, fileName)
  }

  /** The file name shown to the host, if a track was added. */
  get fileName(): string | undefined {
    return this.#fileName
  }

  get revision(): number {
    return this.#revision
  }

  /** The kept copy's path, if there is one. */
  get filePath(): string | undefined {
    return this.#fileName === undefined ? undefined : path.join(this.#directory, this.#fileName)
  }

  /** Copies `source` in, replacing any earlier track. Throws `NotAudioError` for other files. */
  import(source: string): Promise<void> {
    return this.#queue.run(async () => {
      // Picking the kept copy itself changes nothing; copying it would delete it.
      if (path.resolve(path.dirname(source)) === path.resolve(this.#directory)) return
      if (!isPlayableAudio(await readHead(source))) throw new NotAudioError()
      // Copy beside the old track first, so a failed copy leaves it playing.
      await rm(this.#staging, { recursive: true, force: true })
      await mkdir(this.#staging, { recursive: true })
      const fileName = path.basename(source)
      try {
        await copyFile(source, path.join(this.#staging, fileName))
      } catch (error) {
        await rm(this.#staging, { recursive: true, force: true })
        throw error
      }
      await rm(this.#directory, { recursive: true, force: true })
      this.#fileName = undefined
      this.#revision += 1
      await rename(this.#staging, this.#directory)
      this.#fileName = fileName
    })
  }

  remove(): Promise<void> {
    return this.#queue.run(async () => {
      await rm(this.#directory, { recursive: true, force: true })
      this.#fileName = undefined
      this.#revision += 1
    })
  }
}

async function readHead(filePath: string): Promise<Uint8Array> {
  const file = await open(filePath, 'r')
  try {
    const buffer = new Uint8Array(AUDIO_SNIFF_LENGTH)
    const { bytesRead } = await file.read(buffer, 0, AUDIO_SNIFF_LENGTH, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}
