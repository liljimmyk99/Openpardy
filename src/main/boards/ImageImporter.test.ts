// Ported from Macpardy ImageImporterTests, plus the formats sharp needs help with.
import { mkdtemp, readFile, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatOf, makeImage, pixelSize } from '../testing/testImages'
import { encodeBmp } from './bmp'
import {
  ImageImportError,
  importImage,
  importImageFile,
  isDecodable,
  MAX_PIXEL_DIMENSION,
  MAX_SOURCE_BYTES,
  type ImageImportErrorKind,
} from './ImageImporter'

async function importError(body: () => Promise<unknown>): Promise<ImageImportErrorKind> {
  try {
    await body()
  } catch (error) {
    if (error instanceof ImageImportError) return error.kind
    throw error
  }
  throw new Error('expected an ImageImportError')
}

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)

describe('ImageImporter', () => {
  it('keeps a small image its size', async () => {
    const output = await importImage(await makeImage(300, 200))
    expect(await pixelSize(output.data)).toEqual({ width: 300, height: 200 })
  })

  it('downscales a large image to the max dimension', async () => {
    const output = await importImage(await makeImage(4000, 1000))
    expect(await pixelSize(output.data)).toEqual({ width: MAX_PIXEL_DIMENSION, height: 480 })
  })

  it('re-encodes an opaque image as JPEG', async () => {
    const output = await importImage(await makeImage(50, 50, { opaque: true, format: 'jpeg' }))
    expect(output.fileExtension).toBe('jpg')
    expect(await formatOf(output.data)).toBe('jpeg')
  })

  it('keeps a transparent image as PNG', async () => {
    const output = await importImage(await makeImage(50, 50, { opaque: false }))
    expect(output.fileExtension).toBe('png')
    expect(await formatOf(output.data)).toBe('png')
  })

  it.each(['gif', 'webp', 'tiff'] as const)('accepts %s', async (format) => {
    const output = await importImage(await makeImage(40, 30, { opaque: true, format }))
    expect(await pixelSize(output.data)).toEqual({ width: 40, height: 30 })
  })

  it('accepts BMP, opaque and transparent', async () => {
    const pixels = new Uint8Array(4 * 6 * 4).fill(255)
    const opaque = await importImage(encodeBmp(4, 6, pixels))
    expect(opaque.fileExtension).toBe('jpg')
    expect(await pixelSize(opaque.data)).toEqual({ width: 4, height: 6 })
    pixels[3] = 0
    const transparent = await importImage(encodeBmp(4, 6, pixels, true))
    expect(transparent.fileExtension).toBe('png')
  })

  it('accepts HEIC (made with macOS sips)', async () => {
    const heic = await readFile(
      path.join(__dirname, '../../../tests/fixtures/images/red-64x48.heic'),
    )
    const output = await importImage(heic)
    expect(output.fileExtension).toBe('jpg')
    expect(await pixelSize(output.data)).toEqual({ width: 64, height: 48 })
  })

  it('rejects data that is not an image', async () => {
    expect(await importError(() => importImage(utf8('not an image')))).toBe('unsupportedFormat')
  })

  it('reports a corrupt image of a known type as unreadable', async () => {
    const png = await makeImage(10, 10)
    expect(await importError(() => importImage(png.subarray(0, 40)))).toBe('unreadable')
  })

  it('rejects an oversized source', async () => {
    const tooBig = new Uint8Array(MAX_SOURCE_BYTES + 1)
    expect(await importError(() => importImage(tooBig))).toBe('fileTooLarge')
  })

  it('rejects an oversized file before reading it', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'openpardy-image-'))
    try {
      const file = path.join(directory, 'big.png')
      await writeFile(file, '')
      await truncate(file, MAX_SOURCE_BYTES + 1)
      expect(await importError(() => importImageFile(file))).toBe('fileTooLarge')
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  it('tells decodable bytes from garbage', async () => {
    expect(await isDecodable(await makeImage(10, 10))).toBe(true)
    expect(await isDecodable(utf8('garbage'))).toBe(false)
    expect(await isDecodable(new Uint8Array())).toBe(false)
  })
})
