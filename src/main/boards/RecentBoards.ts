// The File ▸ Open Recent list: newest first, no duplicates, capped (Macpardy `RecentBoards`).
// Kept in a JSON file in `userData`; the Electron adapter also tells the OS (Dock / jump list).
// File ▸ Open Recent rebuilds from `onChange`.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { AppLogger } from '../logging/AppLogger'

/** Where the list is kept between launches. */
export interface RecentsStorage {
  load(): Promise<string[]>
  save(paths: readonly string[]): Promise<void>
}

export const RECENT_BOARDS_LIMIT = 10

export function memoryRecentsStorage(initial: readonly string[] = []): RecentsStorage & {
  readonly paths: () => readonly string[]
} {
  let stored = [...initial]
  return {
    paths: () => stored,
    load: () => Promise.resolve([...stored]),
    save: (paths) => {
      stored = [...paths]
      return Promise.resolve()
    },
  }
}

const fileSchema = z.object({ paths: z.array(z.string()) })

/** `<directory>/recent_boards.json`, written atomically. A corrupt file reads as empty. */
export function fileRecentsStorage(directory: string): RecentsStorage {
  const file = path.join(directory, 'recent_boards.json')
  return {
    async load() {
      try {
        return fileSchema.parse(JSON.parse(await readFile(file, 'utf8'))).paths
      } catch {
        return []
      }
    },
    async save(paths) {
      await mkdir(directory, { recursive: true })
      const temp = `${file}.${process.pid}.tmp`
      await writeFile(temp, JSON.stringify({ paths }, null, 2))
      await rename(temp, file)
    },
  }
}

/** Also lists files in the OS's recent documents. Injected so tests don't need Electron. */
export interface OsRecents {
  add(filePath: string): void
  clear(): void
}

export class RecentBoards {
  private pathsValue: string[] = []
  private readonly listeners = new Set<() => void>()
  private saving: Promise<void> = Promise.resolve()

  private constructor(
    private readonly storage: RecentsStorage,
    private readonly limit: number,
    private readonly os: OsRecents | undefined,
  ) {}

  static async create(
    storage: RecentsStorage,
    options: { readonly limit?: number; readonly os?: OsRecents } = {},
  ): Promise<RecentBoards> {
    const recents = new RecentBoards(storage, options.limit ?? RECENT_BOARDS_LIMIT, options.os)
    recents.pathsValue = (await storage.load()).slice(0, recents.limit)
    return recents
  }

  /** Newest first. */
  get paths(): readonly string[] {
    return this.pathsValue
  }

  /** Calls `listener` after every change to the list. Returns a function that removes it. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Moves `filePath` to the top of the list. */
  note(filePath: string): Promise<void> {
    const resolved = path.resolve(filePath)
    const updated = [
      resolved,
      ...this.pathsValue.filter((entry) => path.resolve(entry) !== resolved),
    ]
    this.os?.add(resolved)
    return this.update(updated.slice(0, this.limit))
  }

  /** Drops one entry, e.g. for a file that has gone missing. */
  remove(filePath: string): Promise<void> {
    const resolved = path.resolve(filePath)
    return this.update(this.pathsValue.filter((entry) => path.resolve(entry) !== resolved))
  }

  clear(): Promise<void> {
    this.os?.clear()
    return this.update([])
  }

  private update(updated: string[]): Promise<void> {
    AppLogger.database.change(
      'RecentBoards',
      this.pathsValue.map((entry) => path.basename(entry)),
      updated.map((entry) => path.basename(entry)),
    )
    this.pathsValue = updated
    for (const listener of this.listeners) listener()
    const snapshot = [...updated]
    this.saving = this.saving
      .then(() => this.storage.save(snapshot))
      .catch((error: unknown) => {
        AppLogger.database.error(
          `Failed to save recent boards: ${error instanceof Error ? error.message : String(error)}`,
        )
      })
    return this.saving
  }
}
