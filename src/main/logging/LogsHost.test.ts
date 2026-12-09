import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { captureLogsAsync } from '../../core/logging/captureLogs'
import { createLogger, discardLogs } from '../../core/logging/logger'
import { utcOffsetZero } from '../../core/logging/logLine'
import { fixedClock } from '../../core/util/clock'
import { testScheduler } from '../../core/util/scheduler'
import { readZipDirectory } from '../boards/zipArchive'
import { LogFileStore } from './LogFileStore'
import { LogsHost, type LogsHostDeps } from './LogsHost'

const LAUNCH = Date.UTC(2026, 10, 2, 14, 3, 22)
let dir: string

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'openpardy-logshost-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const makeHost = (overrides: Partial<LogsHostDeps> = {}) => {
  const store = new LogFileStore({
    directory: dir,
    launchedAt: LAUNCH,
    scheduler: testScheduler(),
    newId: () => 'ID',
    reportError: () => undefined,
  })
  const written: { filePath: string; data: Uint8Array }[] = []
  const savedNames: string[] = []
  const host = new LogsHost({
    store,
    clock: fixedClock(LAUNCH + 60_000),
    offset: utcOffsetZero,
    systemInfo: () => ({
      timeZone: 'UTC',
      appVersion: '1.0.0',
      os: 'Test OS',
      machine: 'test',
      buzzerPort: 8472,
      serverRunning: false,
      joinedPhones: 0,
      teamCount: 3,
      addresses: [],
    }),
    chooseSavePath: (name) => {
      savedNames.push(name)
      return Promise.resolve(`/somewhere/${name}`)
    },
    writeFile: (filePath, data) => {
      written.push({ filePath, data })
      return Promise.resolve()
    },
    log: createLogger('database', { clock: fixedClock(), sink: discardLogs }),
    ...overrides,
  })
  return { host, store, written, savedNames }
}

describe('LogsHost', () => {
  it('lists earlier runs without this one', async () => {
    const { host, store } = makeHost()
    store.append([{ id: 'A', at: LAUNCH, level: 'info', category: 'control', message: 'hi' }])
    expect(await host.listRuns()).toEqual([])
  })

  it('exports a zip with the default name and logs only the file name', async () => {
    const { host, store, written, savedNames } = makeHost()
    store.append([{ id: 'A', at: LAUNCH, level: 'info', category: 'control', message: 'hi' }])
    const log = await captureLogsAsync(async () => {
      await host.exportLogs()
    })
    expect(savedNames).toEqual(['Openpardy-Logs-2026-11-02-1404.zip'])
    expect(written).toHaveLength(1)
    const paths = [...readZipDirectory(written[0]?.data ?? new Uint8Array()).keys()]
    expect(paths).toContain('system-info.txt')
    expect(paths).toContain('logs/openpardy-20261102T140322Z.log')
    expect(log.messages).toEqual(['Exported logs to Openpardy-Logs-2026-11-02-1404.zip'])
  })

  it('reports cancel and write failures', async () => {
    const cancelled = makeHost({ chooseSavePath: () => Promise.resolve(undefined) })
    expect(await cancelled.host.exportLogs()).toEqual({ status: 'cancelled' })

    const failing = makeHost({ writeFile: () => Promise.reject(new Error('disk full')) })
    const log = await captureLogsAsync(async () => {
      await failing.host.exportLogs()
    })
    expect(log.messages).toEqual(["Couldn't save the log export: disk full"])
  })
})
