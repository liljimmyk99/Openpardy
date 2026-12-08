// Turns a user-picked image into the bytes stored on a question (Macpardy `ImageImporter`).
//
// - Accepted formats: PNG, JPEG, HEIC/HEIF, GIF (first frame), TIFF, BMP, WebP, recognized
//   from the file's contents, not its extension.
// - Source files over 25 MB are rejected.
// - Images are turned upright (EXIF orientation), downscaled so the longest side is at most
//   1920 px (the Display is 1080p), then re-encoded: PNG if the image has transparency,
//   otherwise JPEG at 85% quality. Re-encoding also drops metadata such as GPS location.

import { stat, readFile } from 'node:fs/promises'
import heicDecode from 'heic-decode'
import sharp, { type Sharp } from 'sharp'
import { sniffImageType, type ImageType } from '../../core/board/imageType'
import type { TranslationKey } from '../../core/i18n/translator'
import { decodeBmp } from './bmp'

export const MAX_SOURCE_BYTES = 25 * 1024 * 1024
export const MAX_PIXEL_DIMENSION = 1920
export const JPEG_QUALITY = 85

export type ImageImportErrorKind = 'fileTooLarge' | 'unsupportedFormat' | 'unreadable'

/** The message shown in the editor for each error. */
export const IMAGE_IMPORT_ERROR_KEY = {
  fileTooLarge: 'create.question.image_error.too_large',
  unsupportedFormat: 'create.question.image_error.unsupported',
  unreadable: 'create.question.image_error.unreadable',
} as const satisfies Record<ImageImportErrorKind, TranslationKey>

export class ImageImportError extends Error {
  constructor(readonly kind: ImageImportErrorKind) {
    super(`image import: ${kind}`)
    this.name = 'ImageImportError'
  }
}

export interface ImportedImage {
  readonly data: Uint8Array
  readonly fileExtension: 'png' | 'jpg'
}

/** A sharp pipeline for the bytes, with whether the source image can be transparent. */
async function open(
  bytes: Uint8Array,
  type: ImageType,
): Promise<{ image: Sharp; hasAlpha: boolean }> {
  switch (type) {
    case 'heic':
    case 'heif': {
      const decoded = await heicDecode({ buffer: bytes })
      const raw = new Uint8Array(
        decoded.data.buffer,
        decoded.data.byteOffset,
        decoded.data.byteLength,
      )
      return {
        image: sharp(raw, { raw: { width: decoded.width, height: decoded.height, channels: 4 } }),
        hasAlpha: raw.some((value, index) => index % 4 === 3 && value !== 255),
      }
    }
    case 'bmp': {
      const decoded = decodeBmp(bytes)
      if (decoded === undefined) throw new ImageImportError('unreadable')
      return {
        image: sharp(decoded.data, {
          raw: { width: decoded.width, height: decoded.height, channels: 4 },
        }),
        hasAlpha: decoded.hasAlpha,
      }
    }
    default: {
      const image = sharp(bytes, { pages: 1 })
      const metadata = await image.metadata()
      return { image, hasAlpha: metadata.hasAlpha }
    }
  }
}

/** Validates, downscales and re-encodes raw image bytes. @throws ImageImportError */
export async function importImage(bytes: Uint8Array): Promise<ImportedImage> {
  if (bytes.length > MAX_SOURCE_BYTES) throw new ImageImportError('fileTooLarge')
  const type = sniffImageType(bytes)
  if (type === undefined) throw new ImageImportError('unsupportedFormat')

  try {
    const { image, hasAlpha } = await open(bytes, type)
    const pipeline = image.rotate().resize({
      width: MAX_PIXEL_DIMENSION,
      height: MAX_PIXEL_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    const output = hasAlpha
      ? await pipeline.png().toBuffer()
      : await pipeline.flatten().jpeg({ quality: JPEG_QUALITY }).toBuffer()
    return { data: new Uint8Array(output), fileExtension: hasAlpha ? 'png' : 'jpg' }
  } catch (error) {
    if (error instanceof ImageImportError) throw error
    throw new ImageImportError('unreadable')
  }
}

/** Reads and imports an image file the user picked. @throws ImageImportError */
export async function importImageFile(filePath: string): Promise<ImportedImage> {
  let bytes: Uint8Array
  try {
    const info = await stat(filePath)
    if (info.size > MAX_SOURCE_BYTES) throw new ImageImportError('fileTooLarge')
    bytes = await readFile(filePath)
  } catch (error) {
    if (error instanceof ImageImportError) throw error
    throw new ImageImportError('unreadable')
  }
  return importImage(bytes)
}

/**
 * Whether the bytes decode as an image. Used to show a placeholder for corrupt images instead
 * of failing to load the board.
 */
export async function isDecodable(bytes: Uint8Array): Promise<boolean> {
  const type = sniffImageType(bytes)
  if (type === undefined) return false
  try {
    const { image } = await open(bytes, type)
    await image.raw().toBuffer()
    return true
  } catch {
    return false
  }
}
