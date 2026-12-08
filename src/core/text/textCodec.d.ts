// `TextEncoder` and `TextDecoder` exist in Node, Electron and every browser, but core's
// tsconfig has no DOM or Node types. Declared here so pure code can convert UTF-8.

interface TextDecoderOptions {
  fatal?: boolean
  ignoreBOM?: boolean
}

declare class TextDecoder {
  constructor(label?: string, options?: TextDecoderOptions)
  decode(input?: Uint8Array): string
}

declare class TextEncoder {
  encode(input?: string): Uint8Array<ArrayBuffer>
}
