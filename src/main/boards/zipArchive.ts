// A small zip reader over fflate that trusts nothing in the archive: entries are found through
// the central directory, inflated into a buffer no bigger than the caller's limit, and checked
// against their declared size and CRC-32 (as ZIPFoundation does for Macpardy). Writing uses
// fflate's `zipSync`.

import { inflateSync, zipSync, type Zippable } from 'fflate'

export class ZipError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ZipError'
  }
}

export interface ZipEntry {
  readonly path: string
  readonly method: number
  readonly crc32: number
  readonly compressedSize: number
  readonly uncompressedSize: number
  readonly localHeaderOffset: number
}

const LOCAL_HEADER = 0x04034b50
const CENTRAL_HEADER = 0x02014b50
const END_OF_CENTRAL_DIRECTORY = 0x06054b50

/** Whether the bytes start like a zip archive (a local header or an empty archive). */
export function isZip(bytes: Uint8Array): boolean {
  return (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))
  )
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

/** Every entry in the central directory, keyed by path. @throws ZipError */
export function readZipDirectory(bytes: Uint8Array): Map<string, ZipEntry> {
  const data = view(bytes)
  // The end record is 22 bytes plus a comment of up to 65,535 bytes.
  let end = -1
  for (
    let offset = bytes.length - 22;
    offset >= Math.max(0, bytes.length - 22 - 0xffff);
    offset--
  ) {
    if (data.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY) {
      end = offset
      break
    }
  }
  if (end < 0) throw new ZipError('no end of central directory')

  const count = data.getUint16(end + 10, true)
  let offset = data.getUint32(end + 16, true)
  const entries = new Map<string, ZipEntry>()
  const decoder = new TextDecoder()
  for (let index = 0; index < count; index++) {
    if (offset + 46 > bytes.length || data.getUint32(offset, true) !== CENTRAL_HEADER) {
      throw new ZipError('bad central directory')
    }
    const nameLength = data.getUint16(offset + 28, true)
    const extraLength = data.getUint16(offset + 30, true)
    const commentLength = data.getUint16(offset + 32, true)
    const path = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength))
    entries.set(path, {
      path,
      method: data.getUint16(offset + 10, true),
      crc32: data.getUint32(offset + 16, true),
      compressedSize: data.getUint32(offset + 20, true),
      uncompressedSize: data.getUint32(offset + 24, true),
      localHeaderOffset: data.getUint32(offset + 42, true),
    })
    offset += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/**
 * The entry's bytes, or throws if they are bigger than `limit`, corrupt, or don't match the
 * declared size and CRC. The output buffer is never bigger than `limit`, whatever the archive
 * claims. @throws ZipError
 */
export function extractEntry(bytes: Uint8Array, entry: ZipEntry, limit: number): Uint8Array {
  if (entry.uncompressedSize > limit) throw new ZipError(`entry over ${limit} bytes`)
  const data = view(bytes)
  const local = entry.localHeaderOffset
  if (local + 30 > bytes.length || data.getUint32(local, true) !== LOCAL_HEADER) {
    throw new ZipError('bad local header')
  }
  const start = local + 30 + data.getUint16(local + 26, true) + data.getUint16(local + 28, true)
  const end = start + entry.compressedSize
  if (end > bytes.length) throw new ZipError('entry runs past the archive')
  const compressed = bytes.subarray(start, end)

  let output: Uint8Array
  switch (entry.method) {
    case 0:
      output = compressed.slice()
      break
    case 8:
      try {
        // A fixed-size buffer: anything past the declared size is dropped, not allocated.
        output = inflateSync(compressed, { out: new Uint8Array(entry.uncompressedSize) })
      } catch {
        throw new ZipError('corrupt deflate data')
      }
      break
    default:
      throw new ZipError(`unsupported compression method ${entry.method}`)
  }
  if (output.length !== entry.uncompressedSize || crc32(output) !== entry.crc32) {
    throw new ZipError('size or checksum mismatch')
  }
  return output
}

export interface ZipInput {
  readonly path: string
  readonly data: Uint8Array
  /** Deflate (true) or store as is (false). */
  readonly compress: boolean
}

/** Builds a zip in memory. */
export function writeZip(entries: readonly ZipInput[]): Uint8Array {
  const files: Zippable = {}
  for (const entry of entries) {
    files[entry.path] = [entry.data, { level: entry.compress ? 6 : 0 }]
  }
  return zipSync(files)
}
