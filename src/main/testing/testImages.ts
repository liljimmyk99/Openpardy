// Test images made with sharp (Macpardy `TestImages`).
import sharp from 'sharp'

export interface MakeImageOptions {
  readonly opaque?: boolean
  readonly format?: 'png' | 'jpeg' | 'gif' | 'webp' | 'tiff'
}

/** A solid-color image. PNG by default; transparent unless `opaque`. */
export async function makeImage(
  width: number,
  height: number,
  { opaque = false, format = 'png' }: MakeImageOptions = {},
): Promise<Uint8Array> {
  const image = sharp({
    create: {
      width,
      height,
      channels: opaque ? 3 : 4,
      background: opaque ? { r: 200, g: 40, b: 40 } : { r: 40, g: 80, b: 200, alpha: 0.5 },
    },
  })
  return new Uint8Array(await image.toFormat(format).toBuffer())
}

export async function pixelSize(bytes: Uint8Array): Promise<{ width: number; height: number }> {
  const metadata = await sharp(bytes).metadata()
  return { width: metadata.width, height: metadata.height }
}

export async function formatOf(bytes: Uint8Array): Promise<string | undefined> {
  return (await sharp(bytes).metadata()).format
}
