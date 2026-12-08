// Ported from Macpardy BoardPackageTests.
import { describe, expect, it } from 'vitest'
import { BOARD_FORMAT_VERSION, encodeBoardFileJson } from '../../core/board/boardFile'
import { captureLogs } from '../../core/logging/captureLogs'
import { sampleBoard } from '../../core/model/fixtures'
import { sequentialIds } from '../../core/util/ids'
import { withQuestion } from '../testing/boards'
import { makeImage } from '../testing/testImages'
import { isDecodable } from './ImageImporter'
import { isZip, PackageError, readGame, writeJsonBoard, writePackage } from './BoardPackage'
import { readZipDirectory, writeZip } from './zipArchive'

const sample = () => [sampleBoard(sequentialIds())]
const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)

const boardJson = (boards = sample(), version = BOARD_FORMAT_VERSION): Uint8Array =>
  utf8(
    encodeBoardFileJson(boards, undefined).replace(
      /"formatVersion" : \d+/,
      `"formatVersion" : ${version}`,
    ),
  )

const archive = (entries: Record<string, Uint8Array>): Uint8Array =>
  writeZip(
    Object.entries(entries).map(([path, data]) => ({
      path,
      data,
      compress: path === 'board.json',
    })),
  )

function packageError(body: () => unknown): string {
  try {
    body()
  } catch (error) {
    if (error instanceof PackageError) return error.error
    if (error instanceof Error) return error.message
  }
  throw new Error('expected an error')
}

describe('BoardPackage round trips', () => {
  it('round-trips images', async () => {
    const png = await makeImage(40, 30)
    const boards = withQuestion(sample(), [0, 0, 0], (q) => ({
      ...q,
      image: { path: 'images/draft.png', data: png },
    }))
    const questionId = boards[0]?.categories[0]?.questions[0]?.id ?? ''

    const packaged = writePackage(boards)
    expect(isZip(packaged)).toBe(true)

    const loaded = readGame(packaged).boards
    const question = loaded[0]?.categories[0]?.questions[0]
    expect(question?.id).toBe(questionId)
    expect(question?.image?.data).toEqual(png)
    expect(question?.image?.path).toBe(`images/${questionId.toLowerCase()}.png`)
    expect(loaded[0]?.categories[0]?.questions[1]?.image).toBeUndefined()
    expect(loaded[0]?.categories.map((c) => c.title)).toEqual(
      boards[0]?.categories.map((c) => c.title),
    )
  })

  it('stores images uncompressed and deflates board.json', () => {
    const boards = withQuestion(sample(), [0, 0, 0], (q) => ({
      ...q,
      image: { path: 'x', data: new Uint8Array(1000) },
    }))
    const entries = [...readZipDirectory(writePackage(boards)).values()]
    expect(entries.find((e) => e.path === 'board.json')?.method).toBe(8)
    expect(entries.find((e) => e.path.startsWith('images/'))?.method).toBe(0)
  })

  it('round-trips without images', () => {
    const boards = sample()
    expect(readGame(writePackage(boards)).boards).toEqual(boards)
  })

  it('drops an image without data on write', () => {
    const boards = withQuestion(sample(), [0, 0, 0], (q) => ({
      ...q,
      image: { path: 'images/gone.png' },
    }))
    expect(
      readGame(writePackage(boards)).boards[0]?.categories[0]?.questions[0]?.image,
    ).toBeUndefined()
  })

  it('keeps the game title', () => {
    expect(readGame(writePackage(sample(), 'Packaged Night')).title).toBe('Packaged Night')
  })
})

describe('BoardPackage legacy and plain JSON', () => {
  it('loads legacy JSON', () => {
    const legacy = `[{"id":"6F9619FF-8B86-D011-B42D-00CF4FC964FF","title":"Old Board","round":"macpardy","categories":[
      {"id":"7F9619FF-8B86-D011-B42D-00CF4FC964FF","title":"Science","questions":[
        {"id":"8F9619FF-8B86-D011-B42D-00CF4FC964FF","value":200,"clue":"Clue","response":"Response","hasBeenPlayed":false,"isDailyDouble":true}
      ]}
    ]}]`
    const boards = readGame(utf8(legacy)).boards
    expect(boards).toHaveLength(1)
    expect(boards[0]?.title).toBe('Old Board')
    const question = boards[0]?.categories[0]?.questions[0]
    expect(question?.clue).toBe('Clue')
    expect(question?.isDailyDouble).toBe(true)
    expect(question?.image).toBeUndefined()
  })

  it('loads versioned board JSON directly', () => {
    const boards = sample()
    expect(readGame(boardJson(boards)).boards).toEqual(boards)
    expect(readGame(writeJsonBoard(boards)).boards).toEqual(boards)
  })

  it('rejects a newer format version', () => {
    expect(packageError(() => readGame(boardJson(sample(), BOARD_FORMAT_VERSION + 1)))).toBe(
      'unsupportedFormatVersion',
    )
  })

  it('loads a package with only board.json', () => {
    const boards = sample()
    expect(readGame(archive({ 'board.json': boardJson(boards) })).boards).toEqual(boards)
  })

  it('rejects a package without board.json', async () => {
    const packaged = archive({ 'images/a.png': await makeImage(2, 2) })
    expect(packageError(() => readGame(packaged))).toBe('missingBoardFile')
  })

  it('rejects a corrupt archive', () => {
    expect(packageError(() => readGame(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3])))).toBe(
      'archiveUnreadable',
    )
  })

  it('rejects an entry whose bytes do not match its checksum', () => {
    const packaged = archive({ 'board.json': boardJson() })
    const entry = readZipDirectory(packaged).get('board.json')
    // Flip a byte inside the compressed data.
    const corrupt = packaged.slice()
    const at = (entry?.localHeaderOffset ?? 0) + 30 + 'board.json'.length + 5
    corrupt[at] = (corrupt[at] ?? 0) ^ 0xff
    expect(packageError(() => readGame(corrupt))).toBe('archiveUnreadable')
  })
})

describe('BoardPackage bad images', () => {
  it('still loads a board whose image file is missing', () => {
    const boards = withQuestion(sample(), [0, 0, 0], (q) => ({
      ...q,
      image: { path: 'images/missing.png' },
    }))
    const { messages } = captureLogs(() => {
      const image = readGame(archive({ 'board.json': boardJson(boards) })).boards[0]?.categories[0]
        ?.questions[0]?.image
      expect(image).toEqual({ path: 'images/missing.png' })
    })
    expect(messages).toContain('Board image missing: images/missing.png')
  })

  it('still loads a board whose image data is corrupt', async () => {
    const boards = withQuestion(sample(), [0, 0, 0], (q) => ({
      ...q,
      image: { path: 'images/bad.png' },
    }))
    const packaged = archive({
      'board.json': boardJson(boards),
      'images/bad.png': utf8('definitely not a png'),
    })
    const image = readGame(packaged).boards[0]?.categories[0]?.questions[0]?.image
    expect(image?.data).toBeDefined()
    expect(await isDecodable(image?.data ?? new Uint8Array())).toBe(false)
  })

  it('ignores an unsafe image path', () => {
    const boards = withQuestion(sample(), [0, 0, 0], (q) => ({
      ...q,
      image: { path: '../board.json' },
    }))
    const image = readGame(archive({ 'board.json': boardJson(boards) })).boards[0]?.categories[0]
      ?.questions[0]?.image
    expect(image?.data).toBeUndefined()
  })
})
