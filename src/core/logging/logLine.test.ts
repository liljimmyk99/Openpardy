// The codec and naming cases of Macpardy's LogFileStoreTests and LogExporterTests.
import { describe, expect, it } from 'vitest'
import {
  archiveFileName,
  decodeLines,
  encodeLine,
  runDateFromFileName,
  runFileName,
  textLine,
  textLog,
  utcOffsetZero,
  type StoredLogEntry,
} from './logLine'

const entry = (overrides: Partial<StoredLogEntry> = {}): StoredLogEntry => ({
  id: 'A1B2C3D4-0000-4000-8000-000000000001',
  at: 1_800_000_000_000,
  level: 'info',
  category: 'buzzer',
  message: 'Join accepted from 192.168.1.23 #ab12',
  ...overrides,
})

describe('run file names', () => {
  it('round-trips without colons', () => {
    const name = runFileName(1_793_628_202_000)
    expect(name).toBe('openpardy-20261102T140322Z.jsonl')
    expect(name).not.toContain(':')
    expect(runDateFromFileName(name)).toBe(1_793_628_202_000)
  })

  it('rejects other files', () => {
    expect(runDateFromFileName('notes.txt')).toBeUndefined()
    expect(runDateFromFileName('openpardy-garbage.jsonl')).toBeUndefined()
    expect(runDateFromFileName('openpardy-20261302T140322Z.jsonl')).toBeUndefined()
    expect(runDateFromFileName('../openpardy-20261102T140322Z.jsonl')).toBeUndefined()
  })
})

describe('JSON lines', () => {
  it('round-trip, with team and remote', () => {
    const entries = [
      entry({ team: 'Red', remote: '192.168.1.23' }),
      entry({ id: 'B', at: 1_800_000_001_250, level: 'warning', category: 'database' }),
    ]
    const text = entries.map((e) => `${encodeLine(e)}\n`).join('')
    expect(decodeLines(text)).toEqual(entries)
  })

  it('write sorted keys, storage and teamName, as Macpardy does', () => {
    const line = encodeLine(entry({ category: 'database', team: 'Red', remote: '10.0.0.2' }))
    expect(Object.keys(JSON.parse(line) as object)).toEqual([
      'category',
      'date',
      'id',
      'level',
      'message',
      'remote',
      'teamName',
    ])
    expect(line).toContain('"category":"storage"')
    expect(line).toContain('"date":"2027-01-15T08:00:00.000Z"')
  })

  it('skip malformed lines', () => {
    const good = encodeLine(entry())
    const text = [good, '{not json', '{"level":"info"}', good, ''].join('\n')
    expect(decodeLines(text)).toEqual([entry(), entry()])
  })
})

describe('text export', () => {
  it('has one line per entry with the level padded', () => {
    const entries = [
      entry({ level: 'warning', message: 'first' }),
      entry({ level: 'warning', message: 'second' }),
    ]
    const lines = textLog(entries, utcOffsetZero).split('\n').filter(Boolean)
    expect(lines).toHaveLength(2)
    expect(lines[0]?.endsWith('warning [buzzer] first')).toBe(true)
    expect(lines[1]?.endsWith('warning [buzzer] second')).toBe(true)
  })

  it('uses local time and the storage name', () => {
    const line = textLine(
      entry({ category: 'database', at: Date.UTC(2026, 10, 2, 14, 3, 22, 123) }),
      () => 120,
    )
    expect(line).toBe(
      '2026-11-02 16:03:22.123 info    [storage] Join accepted from 192.168.1.23 #ab12',
    )
  })

  it('names the archive in local time', () => {
    expect(archiveFileName(1_793_628_202_000, utcOffsetZero)).toBe(
      'Openpardy-Logs-2026-11-02-1403.zip',
    )
    expect(archiveFileName(1_793_628_202_000, () => -60)).toBe('Openpardy-Logs-2026-11-02-1303.zip')
  })
})
