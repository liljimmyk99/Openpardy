// What the Logs window asks of main: earlier runs, one run's lines, and Export Logs… (Macpardy
// `LogsView+Extension` `reloadRuns`, `loadSelectedRun`, `prepareExport`, `exportFinished`).

import path from 'node:path'
import type { Logger } from '../../core/logging/logger'
import { archiveFileName, type UtcOffset } from '../../core/logging/logLine'
import { buildSystemInfoReport, type SystemInfoSnapshot } from '../../core/logging/systemInfoReport'
import type { Clock } from '../../core/util/clock'
import type { LogLine, LogRunView, LogsExportResult } from '../../shared/ipc'
import type { LogFileStore } from './LogFileStore'
import { buildArchive } from './LogExporter'

export interface LogsHostDeps {
  readonly store: LogFileStore
  readonly clock: Clock
  readonly offset: UtcOffset
  /** Everything but the export time, read when the export starts. */
  readonly systemInfo: () => Omit<SystemInfoSnapshot, 'exportedAt'>
  /** Shows the save panel with the default name; the chosen path, or undefined if cancelled. */
  readonly chooseSavePath: (defaultName: string) => Promise<string | undefined>
  readonly writeFile: (filePath: string, data: Uint8Array) => Promise<void>
  /** The Storage category. */
  readonly log: Logger
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export class LogsHost {
  readonly #deps: LogsHostDeps

  constructor(deps: LogsHostDeps) {
    this.#deps = deps
  }

  /** Earlier launches, newest first. This launch is the live view. */
  async listRuns(): Promise<LogRunView[]> {
    const runs = await this.#deps.store.listRuns()
    return runs
      .filter((run) => !run.isCurrent)
      .map((run) => ({ fileName: run.fileName, startedAt: run.startedAt }))
  }

  readRun(fileName: string): Promise<LogLine[]> {
    return this.#deps.store.readRun(fileName)
  }

  async exportLogs(): Promise<LogsExportResult> {
    const { store, clock, offset, log } = this.#deps
    const exportedAt = clock.now()
    let archive: Uint8Array
    try {
      const report = buildSystemInfoReport({ ...this.#deps.systemInfo(), exportedAt })
      const runs = []
      for (const run of await store.allRunFiles()) {
        const raw = await store.readRaw(run.fileName)
        if (raw !== undefined) runs.push({ fileName: run.fileName, raw })
      }
      archive = await buildArchive(runs, report, offset)
    } catch (error) {
      log.error(`Couldn't build the log export: ${message(error)}`)
      return { status: 'failed', message: message(error) }
    }

    const filePath = await this.#deps.chooseSavePath(archiveFileName(exportedAt, offset))
    if (filePath === undefined) {
      log.debug('nav: save panel Export Logs → cancelled')
      return { status: 'cancelled' }
    }
    const fileName = path.basename(filePath)
    try {
      await this.#deps.writeFile(filePath, archive)
    } catch (error) {
      log.error(`Couldn't save the log export: ${message(error)}`)
      return { status: 'failed', message: message(error) }
    }
    log.info(`Exported logs to ${fileName}`)
    return { status: 'saved', fileName }
  }
}
