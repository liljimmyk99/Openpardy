// The auto-save (Macpardy `GameSaveStore`): one `saved_game.json` in `baseDirectory`, written
// atomically (temp file + rename) and serialized through a queue so saves never interleave.
// A save that can't be read, or has another schema version, is discarded.

import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { decodeSnapshot, encodeSnapshot } from '../../core/model/snapshotCodec'
import { phaseLabel } from '../../core/model/phase'
import { SNAPSHOT_SCHEMA_VERSION, type GameSnapshot } from '../../core/model/snapshot'
import { describe } from '../../core/logging/verbose'
import { AppLogger } from '../logging/AppLogger'
import { SerialQueue } from '../util/SerialQueue'

export const SAVE_FILE_NAME = 'saved_game.json'

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export class SaveStore {
  private readonly queue = new SerialQueue()
  private readonly directory: string
  private readonly file: string

  /** @param baseDirectory Where to keep the save: `userData` in the app, a temp dir in tests. */
  constructor(options: { readonly baseDirectory: string }) {
    this.directory = options.baseDirectory
    this.file = path.join(options.baseDirectory, SAVE_FILE_NAME)
  }

  save(snapshot: GameSnapshot): Promise<void> {
    return this.queue.run(async () => {
      await mkdir(this.directory, { recursive: true })
      const text = encodeSnapshot(snapshot)
      const temp = path.join(this.directory, `${randomUUID()}.tmp`)
      await writeFile(temp, text)
      await rename(temp, this.file)
      AppLogger.database.state(
        `Game auto-saved (${Buffer.byteLength(text)} bytes, phase ${describe(phaseLabel(snapshot.phase))})`,
      )
    })
  }

  /** The saved game, or undefined when there's none (a bad save is discarded). */
  load(): Promise<GameSnapshot | undefined> {
    return this.queue.run(async () => {
      let text: string
      try {
        text = await readFile(this.file, 'utf8')
      } catch {
        return undefined
      }
      let snapshot: GameSnapshot
      try {
        snapshot = decodeSnapshot(text)
      } catch (error) {
        AppLogger.database.error(
          `Failed to decode saved game or file corrupted: ${errorText(error)}. Discarding.`,
        )
        await this.remove()
        return undefined
      }
      if (snapshot.schemaVersion !== SNAPSHOT_SCHEMA_VERSION) {
        AppLogger.database.warning(
          `Saved game has unsupported schema version ${snapshot.schemaVersion}. Discarding.`,
        )
        await this.remove()
        return undefined
      }
      AppLogger.database.state(
        `Saved game found (${Buffer.byteLength(text)} bytes, phase ${describe(phaseLabel(snapshot.phase))})`,
      )
      return snapshot
    })
  }

  clear(): Promise<void> {
    return this.queue.run(() => this.remove())
  }

  private async remove(): Promise<void> {
    try {
      await rm(this.file)
      AppLogger.database.state('Saved game cleared')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        AppLogger.database.error(`Failed to clear saved game: ${errorText(error)}`)
      }
    }
  }
}
