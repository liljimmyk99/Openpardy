// A small BMP decoder, since sharp can't read BMP (PORTING.md D6). Handles what image editors
// and screenshots write: uncompressed 24- and 32-bit images (BI_RGB, or BI_BITFIELDS with the
// usual masks), bottom-up or top-down. Anything else is reported as unreadable.

export interface RgbaImage {
  readonly width: number
  readonly height: number
  /** RGBA, 4 bytes per pixel, top row first. */
  readonly data: Uint8Array
  /** Whether any pixel is not fully opaque. */
  readonly hasAlpha: boolean
}

const BI_RGB = 0
const BI_BITFIELDS = 3
const MAX_PIXELS = 100_000_000

/** @returns undefined when the bytes aren't a BMP this decoder supports. */
export function decodeBmp(bytes: Uint8Array): RgbaImage | undefined {
  if (bytes.length < 54 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const pixelOffset = view.getUint32(10, true)
  const headerSize = view.getUint32(14, true)
  if (headerSize < 40) return undefined
  const width = view.getInt32(18, true)
  const rawHeight = view.getInt32(22, true)
  const bitsPerPixel = view.getUint16(28, true)
  const compression = view.getUint32(30, true)
  const height = Math.abs(rawHeight)
  const topDown = rawHeight < 0
  if (width <= 0 || height === 0 || width * height > MAX_PIXELS) return undefined
  if (bitsPerPixel !== 24 && bitsPerPixel !== 32) return undefined
  if (compression !== BI_RGB && !(compression === BI_BITFIELDS && bitsPerPixel === 32)) {
    return undefined
  }

  // 32-bit BI_RGB has no alpha channel (the fourth byte is padding); BITFIELDS may have one.
  let alphaMask = 0
  if (compression === BI_BITFIELDS && headerSize >= 56) alphaMask = view.getUint32(14 + 52, true)
  const bytesPerPixel = bitsPerPixel / 8
  const rowSize = Math.ceil((width * bytesPerPixel) / 4) * 4
  if (pixelOffset + rowSize * height > bytes.length) return undefined

  const data = new Uint8Array(width * height * 4)
  let hasAlpha = false
  for (let y = 0; y < height; y++) {
    const sourceRow = topDown ? y : height - 1 - y
    const rowStart = pixelOffset + sourceRow * rowSize
    for (let x = 0; x < width; x++) {
      const source = rowStart + x * bytesPerPixel
      const target = (y * width + x) * 4
      data[target] = bytes[source + 2] ?? 0
      data[target + 1] = bytes[source + 1] ?? 0
      data[target + 2] = bytes[source] ?? 0
      const alpha = alphaMask === 0xff000000 ? (bytes[source + 3] ?? 255) : 255
      data[target + 3] = alpha
      if (alpha !== 255) hasAlpha = true
    }
  }
  return { width, height, data, hasAlpha }
}

/** Builds an uncompressed 24-bit (or 32-bit with alpha) BMP. For tests. */
export function encodeBmp(
  width: number,
  height: number,
  rgba: Uint8Array,
  withAlpha = false,
): Uint8Array {
  const bytesPerPixel = withAlpha ? 4 : 3
  const headerSize = withAlpha ? 108 : 40
  const rowSize = Math.ceil((width * bytesPerPixel) / 4) * 4
  const pixelOffset = 14 + headerSize
  const out = new Uint8Array(pixelOffset + rowSize * height)
  const view = new DataView(out.buffer)
  out[0] = 0x42
  out[1] = 0x4d
  view.setUint32(2, out.length, true)
  view.setUint32(10, pixelOffset, true)
  view.setUint32(14, headerSize, true)
  view.setInt32(18, width, true)
  view.setInt32(22, height, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, bytesPerPixel * 8, true)
  view.setUint32(30, withAlpha ? BI_BITFIELDS : BI_RGB, true)
  if (withAlpha) {
    view.setUint32(54, 0x00ff0000, true)
    view.setUint32(58, 0x0000ff00, true)
    view.setUint32(62, 0x000000ff, true)
    view.setUint32(66, 0xff000000, true)
  }
  for (let y = 0; y < height; y++) {
    const rowStart = pixelOffset + (height - 1 - y) * rowSize
    for (let x = 0; x < width; x++) {
      const source = (y * width + x) * 4
      const target = rowStart + x * bytesPerPixel
      out[target] = rgba[source + 2] ?? 0
      out[target + 1] = rgba[source + 1] ?? 0
      out[target + 2] = rgba[source] ?? 0
      if (withAlpha) out[target + 3] = rgba[source + 3] ?? 255
    }
  }
  return out
}
