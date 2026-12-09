// One JSONL log file per launch on disk (Macpardy `LogFileStore` + `LogRun`).
//
// - Lines collect in memory and are written about once a second, or at once past 64 KB.
// - A run stops at 5 MB: one warning line says so and later lines of that run are dropped
//   (the live Logs view still shows them).
// - At launch, earlier runs are pruned to leave room for this one: at most 9 earlier runs and
//   15 MB, so the folder stays within 10 runs / 20 MB. Empty runs are deleted; other files in
//   the folder are never touched.
//
// Its own failures go to stderr, never through AppLogger, which would loop back here.

import { appendFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import {
  encodeLine,
  decodeLines,
  runDateFromFileName,
  runFileName,
  type StoredLogEntry,
} from '../../core/logging/logLine'
import type { Cancellable, Scheduler } from '../../core/util/scheduler'
import type { IdGenerator } from '../../core/util/ids'
import { SerialQueue } from '../util/SerialQueue'

export interface LogRun {
  readonly fileName: string
  /** Launch time, epoch milliseconds. */
  readonly startedAt: number
  readonly byteCount: number
  readonly isCurrent: boolean
}

export const LOG_MAX_RUNS = 10
export const LOG_MAX_TOTAL_BYTES = 20 * 1024 * 1024
export const LOG_MAX_RUN_BYTES = 5 * 1024 * 1024
export const LOG_FLUSH_THRESHOLD_BYTES = 64 * 1024
export const LOG_FLUSH_DELAY_MS = 1_000

export interface LogFileStoreOptions {
  /** The Logs folder (`<userData>/Logs` in the app, a temp folder in tests). */
  readonly directory: string
  /** This launch's time, epoch milliseconds: names the current run file. */
  readonly launchedAt: number
  readonly scheduler: Scheduler
  readonly newId: IdGenerator
  readonly maxRuns?: number
  readonly maxTotalBytes?: number
  readonly maxRunBytes?: number
  readonly reportError?: (message: string) => void
}

const byteLength = (text: string): number => Buffer.byteLength(text, 'utf8')

export class LogFileStore {
  readonly directory: string
  readonly maxRuns: number
  readonly maxTotalBytes: number
  readonly maxRunBytes: number
  readonly currentFileName: string

  readonly #queue = new SerialQueue()
  readonly #scheduler: Scheduler
  readonly #newId: IdGenerator
  readonly #reportError: (message: string) => void
  #started: Promise<boolean> | undefined
  #pending: string[] = []
  #pendingBytes = 0
  /** Bytes in the run file plus bytes waiting to be written. */
  #runBytes = 0
  #reachedRunCap = false
  #timer: Cancellable | undefined

  constructor(options: LogFileStoreOptions) {
    this.directory = options.directory
    this.maxRuns = Math.max(1, options.maxRuns ?? LOG_MAX_RUNS)
    this.maxTotalBytes = options.maxTotalBytes ?? LOG_MAX_TOTAL_BYTES
    this.maxRunBytes = Math.min(options.maxRunBytes ?? LOG_MAX_RUN_BYTES, this.maxTotalBytes)
    this.currentFileName = runFileName(options.launchedAt)
    this.#scheduler = options.scheduler
    this.#newId = options.newId
    this.#reportError =
      options.reportError ??
      ((message) => {
        process.stderr.write(`[logging] ${message}\n`)
      })
  }

  get #currentPath(): string {
    return path.join(this.directory, this.currentFileName)
  }

  /** Creates the folder, prunes earlier runs and opens this run. Safe to call more than once. */
  start(): Promise<boolean> {
    this.#started ??= this.#queue.run(async () => {
      try {
        await mkdir(this.directory, { recursive: true })
        await this.#prune(this.maxRuns - 1, this.maxTotalBytes - this.maxRunBytes)
        const existing = await stat(this.#currentPath).catch(() => undefined)
        this.#runBytes += existing?.size ?? 0
        await appendFile(this.#currentPath, '')
        return true
      } catch (error) {
        this.#reportError(`Couldn't open the log folder: ${String(error)}`)
        return false
      }
    })
    return this.#started
  }

  /** Queues lines for this run's file. */
  append(entries: readonly StoredLogEntry[]): void {
    if (this.#reachedRunCap) return
    for (const entry of entries) {
      const line = `${encodeLine(entry)}\n`
      const size = byteLength(line)
      if (this.#runBytes + size > this.maxRunBytes) {
        this.#capReached(entry.at)
        break
      }
      this.#pending.push(line)
      this.#pendingBytes += size
      this.#runBytes += size
    }
    if (this.#pendingBytes >= LOG_FLUSH_THRESHOLD_BYTES) {
      void this.flush()
    } else if (this.#pending.length > 0 && this.#timer === undefined) {
      this.#timer = this.#scheduler.schedule(LOG_FLUSH_DELAY_MS, () => {
        this.#timer = undefined
        void this.flush()
      })
    }
  }

  /** Writes every waiting line now. */
  flush(): Promise<void> {
    this.#timer?.cancel()
    this.#timer = undefined
    const opened = this.start()
    return this.#queue.run(async () => {
      if (!(await opened)) {
        this.#pending = []
        this.#pendingBytes = 0
        return
      }
      if (this.#pending.length === 0) return
      const text = this.#pending.join('')
      this.#pending = []
      this.#pendingBytes = 0
      try {
        await appendFile(this.#currentPath, text, 'utf8')
      } catch (error) {
        this.#reportError(`Couldn't write the log file: ${String(error)}`)
      }
    })
  }

  /** Every run file in the folder, newest first. */
  async listRuns(): Promise<LogRun[]> {
    await this.flush()
    return this.#queue.run(() => this.#listRuns())
  }

  /** Every run file, oldest first (the export order). */
  async allRunFiles(): Promise<LogRun[]> {
    return (await this.listRuns()).reverse()
  }

  /** The lines of one run. `fileName` must be a run file name; anything else reads nothing. */
  async readRun(fileName: string): Promise<StoredLogEntry[]> {
    const raw = await this.readRaw(fileName)
    return raw === undefined ? [] : decodeLines(Buffer.from(raw).toString('utf8'))
  }

  /** The stored bytes of one run, or `undefined` if it's missing or not a run file. */
  async readRaw(fileName: string): Promise<Uint8Array | undefined> {
    if (runDateFromFileName(fileName) === undefined) return undefined
    await this.flush()
    return this.#queue.run(() =>
      readFile(path.join(this.directory, fileName)).catch(() => undefined),
    )
  }

  /**
   * Deletes earlier runs, newest kept first: a run stays while fewer than `keepingRuns` are
   * kept and it fits in `maxBytes`. Empty runs always go. Returns the deleted file names.
   */
  prune(keepingRuns: number, maxBytes: number): Promise<string[]> {
    return this.#queue.run(() => this.#prune(keepingRuns, maxBytes))
  }

  async #listRuns(): Promise<LogRun[]> {
    let names: string[]
    try {
      names = await readdir(this.directory)
    } catch {
      return []
    }
    const runs: LogRun[] = []
    for (const fileName of names) {
      if (fileName.startsWith('.')) continue
      const startedAt = runDateFromFileName(fileName)
      if (startedAt === undefined) continue
      const info = await stat(path.join(this.directory, fileName)).catch(() => undefined)
      if (info === undefined || !info.isFile()) continue
      runs.push({
        fileName,
        startedAt,
        byteCount: info.size,
        isCurrent: fileName === this.currentFileName,
      })
    }
    return runs.sort((a, b) => b.startedAt - a.startedAt)
  }

  async #prune(keepingRuns: number, maxBytes: number): Promise<string[]> {
    const deleted: string[] = []
    let kept = 0
    let keptBytes = 0
    for (const run of await this.#listRuns()) {
      if (run.isCurrent) continue
      if (run.byteCount > 0 && kept < keepingRuns && keptBytes + run.byteCount <= maxBytes) {
        kept += 1
        keptBytes += run.byteCount
        continue
      }
      try {
        await rm(path.join(this.directory, run.fileName), { force: true })
        deleted.push(run.fileName)
      } catch (error) {
        this.#reportError(`Couldn't delete an old log file: ${String(error)}`)
      }
    }
    return deleted
  }

  #capReached(at: number): void {
    this.#reachedRunCap = true
    const megabytes = Math.floor(this.maxRunBytes / 1024 / 1024)
    const note = encodeLine({
      id: this.#newId(),
      at,
      level: 'warning',
      category: 'control',
      message: `Log file reached ${megabytes} MB; later lines from this run are not saved`,
    })
    this.#pending.push(`${note}\n`)
    this.#pendingBytes += byteLength(note) + 1
  }
}
