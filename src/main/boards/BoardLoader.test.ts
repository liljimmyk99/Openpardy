// Ported from Macpardy BoardLoaderTests (the EditorSession cases come with the editor).
import { describe, expect, it } from 'vitest'
import {
  gameTitleFromBoardTitle,
  hasImages,
  makeBoards,
  type ShapeError,
} from '../../core/board/boardDraft'
import { boardToJson, encodeBoardFileJson } from '../../core/board/boardFile'
import { BoardLoadError, type LoadError } from '../../core/board/boardLoadErrors'
import { loadProblems } from '../../core/board/boardLoadReport'
import { importCsvBoards } from '../../core/csv/csvBoardImporter'
import { csvTemplateBytes, csvTemplateRows } from '../../core/csv/csvBoardTemplate'
import { writeCsv } from '../../core/csv/csvParser'
import { captureLogs } from '../../core/logging/captureLogs'
import type { OpenpardyBoard } from '../../core/model/board'
import { ROUND2_VALUES, ROUND1_VALUES } from '../../core/model/boardDefaults'
import { makeQuestion } from '../../core/model/question'
import { toSwiftJson } from '../../core/board/swiftJson'
import { content, deps, makeTestBoards, makeTestDraft, t, withQuestion } from '../testing/boards'
import { makeImage } from '../testing/testImages'
import { fileKind, loadBoardDraft } from './BoardLoader'
import { readGame, writePackage } from './BoardPackage'
import { writeZip } from './zipArchive'

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)
/** `null` writes no game title. */
const json = (boards: readonly OpenpardyBoard[], title: string | null = 'Trivia Night') =>
  utf8(encodeBoardFileJson(boards, title ?? undefined))
const legacyJson = (boards: readonly OpenpardyBoard[]) =>
  utf8(toSwiftJson(boards.map((board) => boardToJson(board, { omitImageData: true }))))

function loadError(bytes: Uint8Array, fileName: string): LoadError {
  try {
    loadBoardDraft(bytes, fileName, deps())
  } catch (error) {
    if (error instanceof BoardLoadError) return error.error
    throw error
  }
  throw new Error(`Expected ${fileName} to fail`)
}

const shape = (error: ShapeError): LoadError => ({ kind: 'shape', error })
const editBoards = (change: (boards: OpenpardyBoard[]) => OpenpardyBoard[]) =>
  change(makeTestBoards())
const editCategories = (
  boards: OpenpardyBoard[],
  index: number,
  change: (categories: OpenpardyBoard['categories']) => OpenpardyBoard['categories'],
): OpenpardyBoard[] =>
  boards.map((board, bi) =>
    bi === index ? { ...board, categories: change(board.categories) } : board,
  )

describe('BoardLoader: dispatch by extension', () => {
  it('picks the file kind from the extension', () => {
    expect(fileKind('json')).toBe('json')
    expect(fileKind('JSON')).toBe('json')
    expect(fileKind('macpardy')).toBe('package')
    expect(fileKind('openpardy')).toBe('package')
    expect(fileKind('zip')).toBe('package')
    expect(fileKind('csv')).toBe('csv')
    expect(fileKind('txt')).toBeUndefined()
    expect(fileKind('')).toBeUndefined()
  })

  it('rejects an unsupported extension', () => {
    expect(loadError(utf8('hello'), 'notes.txt')).toEqual({
      kind: 'unsupportedFileType',
      fileExtension: 'txt',
    })
  })

  it('does not accept a package with a .json extension', () => {
    const packaged = writePackage(makeTestBoards(), 'Trivia Night')
    expect(loadError(packaged, 'game.json')).toEqual({
      kind: 'json',
      problem: { kind: 'notJSON', path: undefined },
      inPackage: false,
    })
  })
})

describe('BoardLoader: JSON', () => {
  it('round-trips through the editor', () => {
    const boards = makeTestBoards()
    const draft = loadBoardDraft(json(boards), 'anything.json', deps())
    expect(draft.title).toBe('Trivia Night')
    expect(hasImages(draft)).toBe(false)
    expect(content(makeBoards(draft, deps()))).toEqual(content(boards))
  })

  it('loads legacy JSON, titled after the file', () => {
    const boards = makeTestBoards()
    const draft = loadBoardDraft(legacyJson(boards), 'old.json', deps())
    expect(content(makeBoards(draft, deps()))).toEqual(content(boards))
    expect(draft.title).toBe('old')
  })

  it('round-trips game and round titles', () => {
    const boards = makeTestBoards()
    expect(boards.map((b) => b.title)).toEqual(['Warm Up', 'Turning Up the Heat', 'The Last Word'])
    const draft = loadBoardDraft(json(boards, 'Trivia Night'), 'renamed-file.json', deps())
    expect(draft.title).toBe('Trivia Night')
    expect(draft.round1Title).toBe('Warm Up')
    expect(draft.round2Title).toBe('Turning Up the Heat')
    expect(draft.finalTitle).toBe('The Last Word')
  })

  it('keeps a package game title', () => {
    const packaged = writePackage(makeTestBoards(), 'Packaged Night')
    expect(readGame(packaged).title).toBe('Packaged Night')
    expect(loadBoardDraft(packaged, 'x.macpardy', deps()).title).toBe('Packaged Night')
  })

  it('loads a file without a game title', () => {
    const data = json(makeTestBoards(), null)
    expect(new TextDecoder().decode(data)).not.toContain('"title" : "Trivia')
    expect(readGame(data).title).toBeUndefined()
    expect(loadBoardDraft(data, 'from-file.json', deps()).title).toBe('from-file')
  })

  it('takes the game title from an old suffixed board title', () => {
    const boards = editBoards((b) =>
      b.map((board, i) => (i === 0 ? { ...board, title: 'Old Game - Macpardy' } : board)),
    )
    const draft = loadBoardDraft(json(boards, null), 'file.json', deps())
    expect(draft.title).toBe('Old Game')
    expect(draft.round1Title).toBe('Old Game - Macpardy')
  })

  it('gives blank round titles the round name', () => {
    const draft = { ...makeTestDraft(), round1Title: '  ', round2Title: '', finalTitle: '' }
    expect(makeBoards(draft, deps()).map((b) => b.title)).toEqual([
      'Openpardy',
      'Double Openpardy',
      'Final Openpardy',
    ])
  })

  it('pre-fills the draft from the file', () => {
    const boards = makeTestBoards()
    const draft = loadBoardDraft(json(boards), 'game.json', deps())
    expect(draft.round1Values).toEqual(ROUND1_VALUES)
    expect(draft.round2Values).toEqual(ROUND2_VALUES)
    expect(draft.round1Categories.map((c) => c.title)).toEqual(
      boards[0]?.categories.map((c) => c.title),
    )
    expect(draft.round2Categories.map((c) => c.title)).toEqual(
      boards[1]?.categories.map((c) => c.title),
    )
    expect(draft.round1Categories[0]?.questions[2]?.isDailyDouble).toBe(true)
    expect(draft.round2Categories[3]?.questions[4]?.isDailyDouble).toBe(true)
    expect(draft.round1Categories[5]?.questions[4]?.clue).toBe('Clue 1-6-1000')
    expect(draft.finalOpenpardy).toEqual({
      category: 'Final Cat',
      clue: 'Final clue',
      response: 'Final answer',
    })
  })

  it('keeps non-standard values, sorted', () => {
    const boards = editCategories(makeTestBoards(), 0, (categories) =>
      categories.map((category) => ({
        ...category,
        questions: [300, 100, 500, 200, 400].map((value) =>
          makeQuestion({ id: deps().newId(), value, clue: `c${value}`, response: `r${value}` }),
        ),
      })),
    )
    const draft = loadBoardDraft(json(boards), 'game.json', deps())
    expect(draft.round1Values).toEqual([100, 200, 300, 400, 500])
    expect(draft.round1Categories[0]?.questions.map((q) => q.clue)).toEqual([
      'c100',
      'c200',
      'c300',
      'c400',
      'c500',
    ])
  })

  it('names invalid JSON', () => {
    expect(loadError(utf8('{ not json'), 'game.json')).toEqual({
      kind: 'json',
      problem: { kind: 'notJSON', path: undefined },
      inPackage: false,
    })
  })

  it('names a missing field', () => {
    const object = JSON.parse(new TextDecoder().decode(json(makeTestBoards()))) as {
      boards: { categories: Record<string, unknown>[] }[]
    }
    delete object.boards[1]?.categories[2]?.['title']
    expect(loadError(utf8(JSON.stringify(object)), 'game.json')).toEqual({
      kind: 'json',
      problem: { kind: 'missingField', path: 'boards[1].categories[2].title' },
      inPackage: false,
    })
  })

  it('names the field in broken legacy JSON', () => {
    const array = JSON.parse(new TextDecoder().decode(legacyJson(makeTestBoards()))) as Record<
      string,
      unknown
    >[]
    if (array[0]) array[0]['round'] = 'triple'
    expect(loadError(utf8(JSON.stringify(array)), 'old.json')).toEqual({
      kind: 'json',
      problem: { kind: 'invalidValue', path: '[0].round' },
      inPackage: false,
    })
  })

  it('tells null, wrong types and bad numbers apart', () => {
    const base = JSON.parse(new TextDecoder().decode(json(makeTestBoards()))) as {
      boards: { categories: { questions: Record<string, unknown>[] }[] }[]
    }
    const problem = (field: string, value: unknown) => {
      const copy = structuredClone(base)
      const question = copy.boards[0]?.categories[0]?.questions[0]
      if (question) question[field] = value
      const error = loadError(utf8(JSON.stringify(copy)), 'game.json')
      return error.kind === 'json' ? error.problem.kind : error.kind
    }
    expect(problem('clue', null)).toBe('nullValue')
    expect(problem('clue', 5)).toBe('wrongType')
    expect(problem('value', 1.5)).toBe('invalidValue')
    expect(problem('id', 'not-a-uuid')).toBe('invalidValue')
  })

  it('never logs clue or response text', () => {
    const { messages } = captureLogs(() => {
      loadBoardDraft(json(makeTestBoards()), 'game.json', deps())
    })
    expect(messages.join('\n')).not.toMatch(/Clue 1-|Answer 1-|Final clue|Final answer/)
  })
})

describe('BoardLoader: packages', () => {
  it('round-trips a package with images', async () => {
    const png = await makeImage(40, 30)
    const boards = makeTestBoards(png)
    const packaged = writePackage(boards, 'Trivia Night')
    const draft = loadBoardDraft(packaged, 'game.openpardy', deps())
    expect(hasImages(draft)).toBe(true)
    expect(draft.round1Categories[1]?.questions[3]?.image?.data).toEqual(png)
    const reloaded = readGame(writePackage(makeBoards(draft, deps()))).boards
    expect(content(reloaded)).toEqual(content(boards))
    expect(reloaded[0]?.categories[1]?.questions[3]?.image?.data).toEqual(png)
  })

  it('loads a package with a .zip or .macpardy extension', () => {
    const packaged = writePackage(makeTestBoards())
    expect(() => loadBoardDraft(packaged, 'game.zip', deps())).not.toThrow()
    expect(() => loadBoardDraft(packaged, 'game.macpardy', deps())).not.toThrow()
  })

  it('keeps a placeholder reference for a missing image', () => {
    const boards = withQuestion(makeTestBoards(), [0, 0, 0], (q) => ({
      ...q,
      image: { path: 'images/gone.png' },
    }))
    const packaged = writeZip([{ path: 'board.json', data: json(boards), compress: true }])
    const draft = loadBoardDraft(packaged, 'game.macpardy', deps())
    expect(draft.round1Categories[0]?.questions[0]?.image).toEqual({ path: 'images/gone.png' })
    expect(hasImages(draft)).toBe(false)
  })

  it('rejects a corrupt package', () => {
    expect(loadError(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]), 'game.macpardy')).toEqual({
      kind: 'package',
      error: 'archiveUnreadable',
    })
    expect(loadError(utf8('plain text'), 'game.zip')).toEqual({
      kind: 'package',
      error: 'archiveUnreadable',
    })
  })

  it('rejects a package without board.json', async () => {
    const packaged = writeZip([
      { path: 'images/a.png', data: await makeImage(2, 2), compress: false },
    ])
    expect(loadError(packaged, 'game.macpardy')).toEqual({
      kind: 'package',
      error: 'missingBoardFile',
    })
  })

  it('names the field in broken board JSON inside a package', () => {
    const packaged = writeZip([
      { path: 'board.json', data: utf8('{"formatVersion":2}'), compress: true },
    ])
    expect(loadError(packaged, 'game.macpardy')).toEqual({
      kind: 'json',
      problem: { kind: 'missingField', path: 'boards' },
      inPackage: true,
    })
  })

  it('reports a newer format', () => {
    const text = new TextDecoder()
      .decode(json(makeTestBoards()))
      .replace('"formatVersion" : 2', '"formatVersion" : 3')
    expect(loadError(utf8(text), 'game.json')).toEqual({ kind: 'newerFormat', version: 3 })
  })
})

describe('BoardLoader: CSV', () => {
  it('loads with the file name as title', () => {
    const draft = loadBoardDraft(csvTemplateBytes(deps()), 'Pub Quiz.csv', deps())
    const expected = importCsvBoards(csvTemplateBytes(deps()), 'Pub Quiz', deps())
    expect(draft.title).toBe('Pub Quiz')
    expect(hasImages(draft)).toBe(false)
    expect(content(makeBoards(draft, deps()))).toEqual(content(expected))
  })

  it('reloads an export as JSON', () => {
    const draft = loadBoardDraft(csvTemplateBytes(deps()), 'quiz.csv', deps())
    const reloaded = loadBoardDraft(json(makeBoards(draft, deps())), 'quiz.json', deps())
    expect(content(makeBoards(reloaded, deps()))).toEqual(content(makeBoards(draft, deps())))
  })

  it('reports the row and column of a bad row', () => {
    const rows = csvTemplateRows(deps())
    const questionColumn = rows[0]?.indexOf('question') ?? -1
    const row = rows[2]
    if (row) row[questionColumn] = '' // spreadsheet row 3
    expect(loadError(utf8(writeCsv(rows)), 'quiz.csv')).toEqual({
      kind: 'csv',
      issues: [{ row: 3, column: 'question', issue: { kind: 'emptyCell' } }],
    })
  })
})

describe('BoardLoader: shape', () => {
  it('rejects a missing round', () => {
    const boards = makeTestBoards().slice(0, 2)
    expect(loadError(json(boards), 'game.json')).toEqual(
      shape({ kind: 'missingRound', round: 'finalOpenpardy' }),
    )
  })

  it('rejects a duplicate round', () => {
    const boards = editBoards((b) => [...b, b[0] as OpenpardyBoard])
    expect(loadError(json(boards), 'game.json')).toEqual(
      shape({ kind: 'duplicateRound', round: 'openpardy' }),
    )
  })

  it('rejects too few categories', () => {
    const boards = editCategories(makeTestBoards(), 0, (c) => c.slice(0, -1))
    expect(loadError(json(boards), 'game.json')).toEqual(
      shape({ kind: 'wrongCategoryCount', round: 'openpardy', found: 5 }),
    )
  })

  it('rejects too many categories', () => {
    const boards = editCategories(makeTestBoards(), 1, (c) => [...c, c[0] as (typeof c)[number]])
    expect(loadError(json(boards), 'game.json')).toEqual(
      shape({ kind: 'wrongCategoryCount', round: 'doubleOpenpardy', found: 7 }),
    )
  })

  it('rejects the wrong clue count', () => {
    let boards = editCategories(makeTestBoards(), 1, (categories) =>
      categories.map((c, i) => (i === 2 ? { ...c, questions: c.questions.slice(0, -1) } : c)),
    )
    expect(loadError(json(boards), 'game.json')).toEqual(
      shape({ kind: 'wrongClueCount', round: 'doubleOpenpardy', category: 'R2 Cat 3', found: 4 }),
    )
    const extra = makeQuestion({
      id: deps().newId(),
      value: 1200,
      clue: 'Extra',
      response: 'Extra',
    })
    boards = editCategories(makeTestBoards(), 0, (categories) =>
      categories.map((c, i) => (i === 0 ? { ...c, questions: [...c.questions, extra] } : c)),
    )
    expect(loadError(json(boards), 'game.json')).toEqual(
      shape({ kind: 'wrongClueCount', round: 'openpardy', category: 'R1 Cat 1', found: 6 }),
    )
  })

  it('rejects mismatched values', () => {
    const boards = withQuestion(makeTestBoards(), [1, 2, 4], (q) => ({ ...q, value: 2500 }))
    expect(loadError(json(boards), 'game.json')).toEqual(
      shape({
        kind: 'mismatchedValues',
        round: 'doubleOpenpardy',
        category: 'R2 Cat 3',
        expected: ROUND2_VALUES,
        found: [...ROUND2_VALUES.slice(0, -1), 2500],
      }),
    )
  })

  it('rejects a final with two clues', () => {
    const extra = makeQuestion({ id: deps().newId(), value: 0, clue: 'Extra', response: 'Extra' })
    const boards = editCategories(makeTestBoards(), 2, (c) =>
      c.map((category) => ({ ...category, questions: [...category.questions, extra] })),
    )
    expect(loadError(json(boards), 'game.json')).toEqual(
      shape({ kind: 'finalShape', categories: 1, questions: 2 }),
    )
  })
})

describe('BoardLoader: titles and messages', () => {
  it('says why counts are wrong', () => {
    const [categories] = loadProblems(
      shape({ kind: 'wrongCategoryCount', round: 'openpardy', found: 5 }),
      t,
    )
    expect(categories?.message).toContain('5')
    expect(categories?.location).toContain('Openpardy')
    const [clues] = loadProblems(
      shape({ kind: 'wrongClueCount', round: 'doubleOpenpardy', category: 'Science', found: 4 }),
      t,
    )
    expect(clues?.message).toContain('4')
    expect(clues?.location).toContain('Science')
  })

  it('falls back to the file name for the title', () => {
    expect(gameTitleFromBoardTitle('Trivia - Macpardy', 'file')).toBe('Trivia')
    expect(gameTitleFromBoardTitle('Trivia - Openpardy', 'file')).toBe('Trivia')
    expect(gameTitleFromBoardTitle('Round 1', 'my-board')).toBe('my-board')
    expect(gameTitleFromBoardTitle('Round 1', ' ')).toBe('Round 1')
    expect(gameTitleFromBoardTitle(' - Macpardy', 'file')).toBe('file')
  })

  it('has a message for every error', () => {
    const errors: LoadError[] = [
      { kind: 'unsupportedFileType', fileExtension: 'txt' },
      { kind: 'unreadable', detail: 'No permission' },
      { kind: 'csv', issues: [{ row: 3, column: 'question', issue: { kind: 'emptyCell' } }] },
      {
        kind: 'json',
        problem: { kind: 'missingField', path: 'boards[0].title' },
        inPackage: false,
      },
      { kind: 'json', problem: { kind: 'notJSON', path: undefined }, inPackage: true },
      { kind: 'package', error: 'missingBoardFile' },
      { kind: 'newerFormat', version: 9 },
      shape({ kind: 'missingRound', round: 'finalOpenpardy' }),
      shape({ kind: 'wrongCategoryCount', round: 'openpardy', found: 5 }),
      shape({ kind: 'wrongClueCount', round: 'doubleOpenpardy', category: 'Science', found: 4 }),
      shape({
        kind: 'mismatchedValues',
        round: 'openpardy',
        category: 'Science',
        expected: [1, 2],
        found: [1],
      }),
      shape({ kind: 'finalShape', categories: 2, questions: 2 }),
    ]
    for (const error of errors) {
      const problems = loadProblems(error, t)
      expect(problems.length, error.kind).toBeGreaterThan(0)
      for (const problem of problems) {
        expect(problem.message, error.kind).not.toBe('')
        expect(problem.message, error.kind).not.toMatch(/^board_load\.|^csv\./)
        expect(problem.message, error.kind).not.toMatch(/\{\d\}/)
      }
    }
  })

  it('puts the field path in JSON locations', () => {
    const [problem] = loadProblems(
      {
        kind: 'json',
        problem: { kind: 'missingField', path: 'boards[0].title' },
        inPackage: false,
      },
      t,
    )
    expect(problem?.location).toBe('Field “boards[0].title”')
    const [inPackage] = loadProblems(
      { kind: 'json', problem: { kind: 'missingField', path: 'boards' }, inPackage: true },
      t,
    )
    expect(inPackage?.location).toBe('board.json, field “boards”')
  })
})
