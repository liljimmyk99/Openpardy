// Image types recognized from their first bytes, not a file extension (Macpardy uses ImageIO's
// type detection). Pure, so both the package writer and the image importer can use it.

export type ImageType = 'png' | 'jpeg' | 'gif' | 'tiff' | 'bmp' | 'webp' | 'heic' | 'heif'

const startsWith = (bytes: Uint8Array, prefix: readonly number[], at = 0): boolean =>
  prefix.every((byte, index) => bytes[at + index] === byte)

const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0))

const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx'])
const HEIF_BRANDS = new Set(['mif1', 'msf1'])

export function sniffImageType(bytes: Uint8Array): ImageType | undefined {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg'
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'gif'
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])) {
    return 'tiff'
  }
  if (startsWith(bytes, ascii('BM')) && bytes.length > 26) return 'bmp'
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'webp'
  if (startsWith(bytes, ascii('ftyp'), 4)) {
    const brand = String.fromCharCode(...bytes.subarray(8, 12))
    if (HEIC_BRANDS.has(brand)) return 'heic'
    if (HEIF_BRANDS.has(brand)) return 'heif'
  }
  return undefined
}

/**
 * The file extension for image bytes, used for paths inside a package. Matches the preferred
 * extension Apple's `UTType` gives (`jpeg`, not `jpg`); `img` when the type is unknown.
 */
export function imageFileExtension(bytes: Uint8Array): string {
  return sniffImageType(bytes) ?? 'img'
}
