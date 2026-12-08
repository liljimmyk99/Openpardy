// JSON text in the style of Swift's `JSONEncoder` with `.prettyPrinted, .sortedKeys`: two-space
// indent, `"key" : value`, keys sorted, `/` escaped as `\/`, no trailing newline. Board files
// written this way diff cleanly against files saved by Macpardy.

/** A value that can be written: what `JSON.parse` returns, minus `undefined` members. */
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue | undefined }

function escapeString(text: string): string {
  let out = '"'
  for (const char of text) {
    switch (char) {
      case '"':
        out += '\\"'
        break
      case '\\':
        out += '\\\\'
        break
      case '/':
        out += '\\/'
        break
      case '\n':
        out += '\\n'
        break
      case '\r':
        out += '\\r'
        break
      case '\t':
        out += '\\t'
        break
      case '\b':
        out += '\\b'
        break
      case '\f':
        out += '\\f'
        break
      default: {
        const code = char.codePointAt(0) ?? 0
        out += code < 0x20 ? `\\u${code.toString(16).padStart(4, '0')}` : char
      }
    }
  }
  return `${out}"`
}

function write(value: JsonValue, indent: string): string {
  if (value === null) return 'null'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RangeError('JSON numbers must be finite')
    return String(value)
  }
  if (typeof value === 'string') return escapeString(value)
  const inner = `${indent}  `
  if (isArray(value)) {
    if (value.length === 0) return '[\n\n' + indent + ']'
    return `[\n${value.map((item) => inner + write(item, inner)).join(',\n')}\n${indent}]`
  }
  const keys = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort(compareKeys)
  if (keys.length === 0) return '{\n\n' + indent + '}'
  const members = keys.map(
    (key) => `${inner}${escapeString(key)} : ${write(value[key] as JsonValue, inner)}`,
  )
  return `{\n${members.join(',\n')}\n${indent}}`
}

function isArray(value: JsonValue): value is readonly JsonValue[] {
  return Array.isArray(value)
}

/** Swift sorts keys by their Unicode scalars; for the ASCII keys in our files this is code order. */
function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** `value` as Swift's pretty-printed, sorted-key JSON. Members set to `undefined` are left out. */
export function toSwiftJson(value: JsonValue): string {
  return write(value, '')
}
