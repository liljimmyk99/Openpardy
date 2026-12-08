// Base64 without `Buffer` or `btoa`, so core stays free of Node and DOM APIs. Used for image
// bytes embedded in auto-saves, as Swift's `JSONEncoder` writes `Data`.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const LOOKUP = new Map<string, number>(Array.from(ALPHABET, (char, index) => [char, index]))

/** Standard base64 with `=` padding, as Swift writes `Data`. */
export function encodeBase64(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0
    const b = bytes[i + 1] ?? 0
    const c = bytes[i + 2] ?? 0
    const triple = (a << 16) | (b << 8) | c
    out += ALPHABET.charAt((triple >> 18) & 63)
    out += ALPHABET.charAt((triple >> 12) & 63)
    out += i + 1 < bytes.length ? ALPHABET.charAt((triple >> 6) & 63) : '='
    out += i + 2 < bytes.length ? ALPHABET.charAt(triple & 63) : '='
  }
  return out
}

/** Decodes standard base64 (padding optional). Returns `undefined` for anything else. */
export function decodeBase64(text: string): Uint8Array | undefined {
  const clean = text.replace(/=+$/, '')
  if (clean.length % 4 === 1) return undefined
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4))
  let buffer = 0
  let bits = 0
  let index = 0
  for (const char of clean) {
    const value = LOOKUP.get(char)
    if (value === undefined) return undefined
    buffer = (buffer << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out[index++] = (buffer >> bits) & 0xff
    }
  }
  return out
}
