// A minimal RFC 4180 CSV reader and writer (Macpardy `CSVParser`).
//
// - Input must be UTF-8. A leading byte-order mark is skipped.
// - Fields may be quoted with `"`. Quoted fields can contain commas, line breaks, and doubled
//   quotes (`""` → `"`).
// - Records end with `\n`, `\r\n`, or `\r` outside quotes.
// - A trailing line break at the end of the file doesn't start a new record.

/**
 * One record (spreadsheet row). `row` is 1-based and counts records, so it matches the row
 * number a spreadsheet app shows even when a cell contains line breaks.
 */
export interface CsvRecord {
  readonly row: number
  readonly fields: readonly string[]
}

export type CsvParseError =
  /** The bytes aren't valid UTF-8. */
  | { readonly kind: 'notUTF8' }
  /** A quoted field is still open at the end of the file; `row` is where the quote started. */
  | { readonly kind: 'unclosedQuote'; readonly row: number }
  /** Characters after a closing quote, before the next comma or line break (`"abc"def`). */
  | { readonly kind: 'unexpectedCharacterAfterQuote'; readonly row: number }

export class CsvParseException extends Error {
  constructor(readonly error: CsvParseError) {
    super(`csv: ${error.kind}`)
    this.name = 'CsvParseException'
  }
}

const UTF8_BOM = [0xef, 0xbb, 0xbf]

/** Decodes UTF-8 bytes, skipping a BOM. @throws CsvParseException (`notUTF8`). */
export function decodeUtf8(bytes: Uint8Array): string {
  const hasBom = UTF8_BOM.every((byte, index) => bytes[index] === byte)
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      hasBom ? bytes.subarray(UTF8_BOM.length) : bytes,
    )
  } catch {
    throw new CsvParseException({ kind: 'notUTF8' })
  }
}

/** @throws CsvParseException */
export function parseCsvBytes(bytes: Uint8Array): CsvRecord[] {
  return parseCsv(decodeUtf8(bytes))
}

/** @throws CsvParseException */
export function parseCsv(input: string): CsvRecord[] {
  const text = input.startsWith('\uFEFF') ? input.slice(1) : input
  const chars = Array.from(text)

  const records: CsvRecord[] = []
  let fields: string[] = []
  let field = ''
  let inQuotes = false
  let fieldWasQuoted = false
  let quoteStartRow = 1
  let recordHasContent = false

  const endField = (): void => {
    fields.push(field)
    field = ''
    fieldWasQuoted = false
  }
  const endRecord = (): void => {
    endField()
    records.push({ row: records.length + 1, fields })
    fields = []
    recordHasContent = false
  }

  let i = 0
  while (i < chars.length) {
    const c = chars[i] ?? ''

    if (inQuotes) {
      if (c === '"') {
        if (chars[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
      } else {
        field += c
      }
      i += 1
      continue
    }

    switch (c) {
      case '"':
        if (field === '' && !fieldWasQuoted) {
          inQuotes = true
          fieldWasQuoted = true
          quoteStartRow = records.length + 1
          recordHasContent = true
        } else if (fieldWasQuoted) {
          throw new CsvParseException({
            kind: 'unexpectedCharacterAfterQuote',
            row: records.length + 1,
          })
        } else {
          // A stray quote inside an unquoted field is kept as is, as spreadsheet apps do.
          field += c
        }
        break
      case ',':
        endField()
        recordHasContent = true
        break
      case '\r':
        endRecord()
        if (chars[i + 1] === '\n') i += 1
        break
      case '\n':
        endRecord()
        break
      default:
        if (fieldWasQuoted) {
          throw new CsvParseException({
            kind: 'unexpectedCharacterAfterQuote',
            row: records.length + 1,
          })
        }
        field += c
        recordHasContent = true
    }
    i += 1
  }

  if (inQuotes) throw new CsvParseException({ kind: 'unclosedQuote', row: quoteStartRow })
  if (recordHasContent || field !== '') endRecord()
  return records
}

/** Escapes a value for writing: quoted only when it needs to be. */
export function escapeCsv(value: string): string {
  if (!/[,"\n\r]/.test(value)) return value
  return `"${value.replaceAll('"', '""')}"`
}

/** Joins rows into CSV text with `\r\n` line endings (RFC 4180). */
export function writeCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n') + '\r\n'
}
