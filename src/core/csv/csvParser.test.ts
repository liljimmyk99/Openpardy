// Ported from Macpardy CSVParserTests.
import { describe, expect, it } from 'vitest'
import {
  CsvParseException,
  parseCsv,
  parseCsvBytes,
  writeCsv,
  type CsvParseError,
} from './csvParser'

const fields = (text: string): (readonly string[])[] =>
  parseCsv(text).map((record) => record.fields)
const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)

function parseError(body: () => unknown): CsvParseError {
  try {
    body()
  } catch (error) {
    if (error instanceof CsvParseException) return error.error
    throw error
  }
  throw new Error('expected a CsvParseException')
}

describe('csvParser', () => {
  it('reads simple rows', () => {
    expect(fields('a,b,c\n1,2,3\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ])
  })

  it('reads a file without a trailing newline', () => {
    expect(fields('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('accepts CRLF and CR line endings', () => {
    expect(fields('a,b\r\n1,2\r3,4\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ])
  })

  it('reads quoted commas, quotes and newlines', () => {
    const text = 'q,a\n"Hello, world","She said ""hi"""\n"line one\nline two",x\n'
    expect(fields(text)).toEqual([
      ['q', 'a'],
      ['Hello, world', 'She said "hi"'],
      ['line one\nline two', 'x'],
    ])
  })

  it('counts records, not lines, for row numbers', () => {
    const records = parseCsv('h\n"a\nb"\nc\n')
    expect(records.map((record) => record.row)).toEqual([1, 2, 3])
    expect(records[2]?.fields).toEqual(['c'])
  })

  it('reads empty fields and an empty quoted field', () => {
    expect(fields('a,,"",d\n')).toEqual([['a', '', '', 'd']])
  })

  it('skips a byte-order mark', () => {
    const data = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8('round,category\n')])
    expect(parseCsvBytes(data).map((record) => record.fields)).toEqual([['round', 'category']])
  })

  it('rejects invalid UTF-8', () => {
    const data = new Uint8Array([0x61, 0x2c, 0xff, 0xfe, 0x0a])
    expect(parseError(() => parseCsvBytes(data))).toEqual({ kind: 'notUTF8' })
  })

  it('reports the row an unclosed quote starts in', () => {
    expect(parseError(() => parseCsv('a\nb\n"open\nstill open\n'))).toEqual({
      kind: 'unclosedQuote',
      row: 3,
    })
  })

  it('rejects text after a closing quote', () => {
    expect(parseError(() => parseCsv('a\n"abc"def\n'))).toEqual({
      kind: 'unexpectedCharacterAfterQuote',
      row: 2,
    })
  })

  it('reads non-English text', () => {
    expect(fields('¿Qué?,日本語,Ελληνικά,🎉\n')).toEqual([['¿Qué?', '日本語', 'Ελληνικά', '🎉']])
  })

  it('round-trips what it writes', () => {
    const rows = [
      ['a', 'b,c'],
      ['"quoted"', 'line\nbreak'],
      ['', 'plain'],
    ]
    expect(fields(writeCsv(rows))).toEqual(rows)
  })
})
