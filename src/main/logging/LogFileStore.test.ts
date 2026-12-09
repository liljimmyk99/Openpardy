// Port of Macpardy's LogFileStoreTests (the file-name and JSONL cases are in
// core/logging/logLine.test.ts).
import { mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runFileName, type StoredLogEntry } from '../../core/logging/logLine'
import { testScheduler } from '../../core/util/scheduler'
import { LogFileStore, type LogFileStoreOptions } from './LogFileStore'

const BASE = 1_800_000_000_000
const date = (seconds: number): number => BASE + seconds * 1000

let dir: string
let nextId = 0

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'openpardy-logs-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const makeStore = (options: Partial<LogFileStoreOptions> = {}): LogFileStore =>
  new LogFileStore({
    directory: dir,
    launchedAt: date(0),
    scheduler: testScheduler(),
    newId: () => `ID-${nextId++}`,
    reportError: () => undefined,
    ...options,
  })

const makeRun = async (seconds: number, size = 10): Promise<string> => {
  const name = runFileName(date(seconds))
  await writeFile(path.join(dir, name), Buffer.alloc(size, 0x41))
  return name
}

const entry = (
  message: string,
  seconds = 0,
  extra: Partial<StoredLogEntry> = {},
): StoredLogEntry => ({
  id: `E-${message}`,
  at: date(seconds),
  level: 'info',
  category: 'buzzer',
  message,
  ...extra,
})

const files = async (): Promise<string[]> => (await readdir(dir)).sort()

describe('LogFileStoreTests', () => {
  it('JSON lines round-trip through the store', async () => {
    const store = makeStore()
    const entries = [
      entry('Claim accepted', 0, { team: 'Red', remote: '192.168.1.23' }),
      entry('Saved boards', 1.25, { category: 'database' }),
    ]
    store.append(entries)
    await store.flush()
    const runs = await store.listRuns()
    expect(runs).toHaveLength(1)
    expect(runs[0]?.isCurrent).toBe(true)
    expect(runs[0]?.startedAt).toBe(date(0))
    expect(await store.readRun(runs[0]?.fileName ?? '')).toEqual(entries)
  })

  it('writes after a second, or at once past 64 KB', async () => {
    const scheduler = testScheduler()
    const store = makeStore({ scheduler })
    await store.start()
    store.append([entry('one')])
    const current = path.join(dir, store.currentFileName)
    expect((await stat(current)).size).toBe(0)
    scheduler.advance(1000)
    await store.prune(100, Number.MAX_SAFE_INTEGER) // waits for the queued flush
    expect((await stat(current)).size).toBeGreaterThan(0)

    const big = Array.from({ length: 800 }, (_, i) => entry(`line ${i} ${'x'.repeat(80)}`))
    store.append(big)
    await store.prune(100, Number.MAX_SAFE_INTEGER)
    expect((await stat(current)).size).toBeGreaterThan(64 * 1024)
  })

  it('run cap stops writing and leaves a note', async () => {
    const store = makeStore({ maxTotalBytes: 10_000, maxRunBytes: 1_000 })
    store.append(Array.from({ length: 50 }, (_, i) => entry(`line ${String(i).padStart(2, '0')}`)))
    store.append([entry('after the cap')])
    await store.flush()
    const run = (await store.listRuns())[0]
    const read = await store.readRun(run?.fileName ?? '')
    expect(read.length).toBeLessThan(50)
    expect(read.at(-1)?.message).toContain('later lines from this run are not saved')
    expect(read.at(-1)?.level).toBe('warning')
    expect(read.some((e) => e.message === 'after the cap')).toBe(false)
    expect(run?.byteCount).toBeLessThan(1_300)
  })

  it('start prunes by count keeping the newest runs', async () => {
    for (let i = 1; i <= 12; i++) await makeRun(-i * 60)
    const store = makeStore({ maxRuns: 10 })
    await store.start()
    const remaining = await files()
    expect(remaining).toHaveLength(10)
    expect(remaining).toContain(runFileName(date(-60)))
    for (const i of [10, 11, 12]) expect(remaining).not.toContain(runFileName(date(-i * 60)))
  })

  it('start prunes by size leaving room for this run', async () => {
    for (const i of [0, 1, 2, 3, 4]) await makeRun(i, 400)
    const store = makeStore({ launchedAt: date(1000), maxTotalBytes: 2_000, maxRunBytes: 1_000 })
    await store.start()
    expect(await files()).toEqual(
      [runFileName(date(3)), runFileName(date(4)), runFileName(date(1000))].sort(),
    )
  })

  it('prune never deletes the current run or other files', async () => {
    await makeRun(-10)
    await writeFile(path.join(dir, 'notes.txt'), 'keep me')
    const store = makeStore({ launchedAt: date(0) })
    store.append([entry('hello')])
    await store.flush()
    const deleted = await store.prune(0, 0)
    expect(deleted).toEqual([runFileName(date(-10))])
    expect(await files()).toEqual(['notes.txt', runFileName(date(0))].sort())
  })

  it('empty earlier runs are deleted', async () => {
    await makeRun(-20, 0)
    await makeRun(-10, 5)
    const store = makeStore()
    await store.start()
    expect(await files()).toEqual([runFileName(date(-10)), runFileName(date(0))].sort())
  })

  it('all run files are oldest first', async () => {
    await makeRun(-30)
    await makeRun(-10)
    await makeRun(-20)
    const store = makeStore()
    store.append([entry('now')])
    expect((await store.allRunFiles()).map((run) => run.startedAt)).toEqual([
      date(-30),
      date(-20),
      date(-10),
      date(0),
    ])
  })

  it('reads nothing for a name that is not a run file', async () => {
    await writeFile(path.join(dir, 'notes.txt'), 'secret')
    const store = makeStore()
    expect(await store.readRun('notes.txt')).toEqual([])
    expect(await store.readRaw('../notes.txt')).toBeUndefined()
  })
})
