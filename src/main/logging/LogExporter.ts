// The Export Logs… zip (Macpardy `LogExporter`):
//
//   system-info.txt
//   logs/openpardy-<launch>.log     readable text, one line per entry, local time
//   raw/openpardy-<launch>.jsonl    the stored file, unchanged
//
// Runs oldest first. fflate's async zip compresses off the main thread.

import { zip, type AsyncZippable } from 'fflate'
import {
  decodeLines,
  RUN_FILE_EXTENSION,
  textLog,
  type UtcOffset,
} from '../../core/logging/logLine'

export interface ExportRun {
  readonly fileName: string
  readonly raw: Uint8Array
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function buildArchive(
  runs: readonly ExportRun[],
  systemInfo: string,
  offset: UtcOffset,
): Promise<Uint8Array> {
  const files: AsyncZippable = { 'system-info.txt': encoder.encode(systemInfo) }
  for (const run of runs) {
    const base = run.fileName.endsWith(RUN_FILE_EXTENSION)
      ? run.fileName.slice(0, -RUN_FILE_EXTENSION.length)
      : run.fileName
    files[`logs/${base}.log`] = encoder.encode(
      textLog(decodeLines(decoder.decode(run.raw)), offset),
    )
    files[`raw/${base}.jsonl`] = run.raw
  }
  return new Promise((resolve, reject) => {
    zip(files, { level: 6 }, (error, data) => {
      if (error) reject(error)
      else resolve(data)
    })
  })
}
