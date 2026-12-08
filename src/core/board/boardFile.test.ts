import { describe, expect, it } from 'vitest'
import { sampleBoard } from '../model/fixtures'
import { sequentialIds } from '../util/ids'
import {
  assignImagePaths,
  BoardFileDecodeError,
  decodeGameJson,
  encodeBoardFileJson,
  isSafeImagePath,
  type BoardFileError,
} from './boardFile'
import { imageFileExtension, sniffImageType } from './imageType'

function decodeError(text: string): BoardFileError {
  try {
    decodeGameJson(text)
  } catch (error) {
    if (error instanceof BoardFileDecodeError) return error.error
    throw error
  }
  throw new Error('expected a decode error')
}

describe('boardFile', () => {
  it('follows the safe image path rules', () => {
    expect(isSafeImagePath('images/a.png')).toBe(true)
    expect(isSafeImagePath('images/../a.png')).toBe(false)
    expect(isSafeImagePath('../a.png')).toBe(false)
    expect(isSafeImagePath('/images/a.png')).toBe(false)
    expect(isSafeImagePath('images/')).toBe(false)
    expect(isSafeImagePath('images/..')).toBe(false)
    expect(isSafeImagePath('images\\a.png')).toBe(false)
    expect(isSafeImagePath('board.json')).toBe(false)
  })

  it('always writes hasBeenPlayed and isDailyDouble, in Swift style', () => {
    const text = encodeBoardFileJson([sampleBoard(sequentialIds())], 'Night')
    expect(text.startsWith('{\n  "boards" : [')).toBe(true)
    expect(text.endsWith('  "formatVersion" : 2,\n  "title" : "Night"\n}')).toBe(true)
    expect(text).toContain('"hasBeenPlayed" : false')
    expect(text).toContain('"isDailyDouble" : false')
    expect(text).toContain('"round" : "macpardy"')
  })

  it('omits the title when there is none', () => {
    expect(encodeBoardFileJson([sampleBoard(sequentialIds())], undefined)).not.toContain(
      '"title" : "Night"',
    )
  })

  it('writes ids in uppercase, whatever case it read', () => {
    const text = encodeBoardFileJson([sampleBoard(sequentialIds('ABCDEF01'))], undefined)
    const lower = text.replaceAll('ABCDEF01', 'abcdef01')
    expect(encodeBoardFileJson(decodeGameJson(lower).boards, undefined)).toBe(text)
  })

  it('accepts a byte-order mark and leading whitespace for legacy arrays', () => {
    expect(decodeGameJson('\uFEFF \n[]').boards).toEqual([])
  })

  it('reports a top-level value of the wrong type without a path', () => {
    expect(decodeError('42')).toEqual({
      kind: 'json',
      problem: { kind: 'wrongType', path: undefined },
    })
  })

  it('gives package images unique paths from question ids and drops empty ones', () => {
    const board = sampleBoard(sequentialIds())
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const withImages = {
      ...board,
      categories: board.categories.map((category, ci) => ({
        ...category,
        questions: category.questions.map((question, qi) =>
          ci === 0 && qi === 0
            ? { ...question, image: { path: 'x.png', data: png } }
            : ci === 0 && qi === 1
              ? { ...question, image: { path: 'gone.png' } }
              : question,
        ),
      })),
    }
    const { boards, images } = assignImagePaths([withImages], imageFileExtension)
    const id = board.categories[0]?.questions[0]?.id.toLowerCase()
    expect(images).toEqual([{ path: `images/${id}.png`, data: png }])
    expect(boards[0]?.categories[0]?.questions[1]?.image).toBeUndefined()
  })
})

describe('imageType', () => {
  const bytes = (...values: number[]) => new Uint8Array(values)
  const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0))

  it('recognizes formats from their first bytes', () => {
    expect(sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('png')
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg')
    expect(sniffImageType(bytes(...ascii('GIF89a')))).toBe('gif')
    expect(sniffImageType(bytes(0x49, 0x49, 0x2a, 0))).toBe('tiff')
    expect(sniffImageType(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')))).toBe('webp')
    expect(sniffImageType(bytes(0, 0, 0, 24, ...ascii('ftypheic')))).toBe('heic')
    expect(sniffImageType(bytes(0, 0, 0, 24, ...ascii('ftypmif1')))).toBe('heif')
    expect(sniffImageType(bytes(...ascii('hello')))).toBeUndefined()
  })

  it("uses Apple's preferred extensions, and img when unknown", () => {
    expect(imageFileExtension(bytes(0xff, 0xd8, 0xff))).toBe('jpeg')
    expect(imageFileExtension(bytes(1, 2, 3))).toBe('img')
  })
})
