// Port of Macpardy's LogExporterTests (file name and system info cases are in core/logging).
import { describe, expect, it } from 'vitest'
import {
  encodeLine,
  runFileName,
  utcOffsetZero,
  type StoredLogEntry,
} from '../../core/logging/logLine'
import { extractEntry, readZipDirectory } from '../boards/zipArchive'
import { buildArchive } from './LogExporter'

const entry: StoredLogEntry = {
  id: 'A1B2C3D4-0000-4000-8000-000000000001',
  at: 1_800_000_000_000,
  level: 'info',
  category: 'buzzer',
  message: 'Join accepted from 192.168.1.23 #ab12',
}

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)

describe('LogExporterTests', () => {
  it('archive holds system info, text logs and raw runs', async () => {
    const fileName = runFileName(1_800_000_000_000)
    const base = fileName.replace('.jsonl', '')
    const raw = new TextEncoder().encode(`${encodeLine(entry)}\n`)
    const archive = await buildArchive([{ fileName, raw }], 'Openpardy log export\n', utcOffsetZero)

    const directory = readZipDirectory(archive)
    expect([...directory.keys()].sort()).toEqual(
      ['system-info.txt', `logs/${base}.log`, `raw/${base}.jsonl`].sort(),
    )
    const read = (path: string): Uint8Array => {
      const zipEntry = directory.get(path)
      if (zipEntry === undefined) throw new Error(`missing ${path}`)
      return extractEntry(archive, zipEntry, 10_000_000)
    }
    expect(text(read('system-info.txt'))).toBe('Openpardy log export\n')
    expect(text(read(`logs/${base}.log`))).toContain(
      'info    [buzzer] Join accepted from 192.168.1.23 #ab12',
    )
    expect(read(`raw/${base}.jsonl`)).toEqual(raw)
  })
})
