import { describe, expect, it } from 'vitest'
import type { AppIntent } from '../../shared/ipc'
import { makeTestDraft } from '../testing/boards'
import {
  EDITOR_TEXT_MAX_LENGTH,
  parseBoardOpenAnswer,
  parseEditorOpenRequest,
  parseEditorSaveRequest,
  parseIntent,
  parseLogEntry,
  parseQuestionId,
  parseUndoMenuState,
  RENDERER_LOG_MAX_LENGTH,
} from './schemas'

describe('parseIntent', () => {
  const good: AppIntent[] = [
    { type: 'startGame' },
    { type: 'playBuiltIn', gameId: 'classic-game-1.json' },
    { type: 'renameTeam', teamId: 'A', name: 'Cats' },
    { type: 'selectQuestion', questionId: 'Q', categoryTitle: 'Rivers' },
    { type: 'moveHighlight', direction: 'left' },
    { type: 'highlightTile', position: { column: 2, row: 4 } },
    { type: 'adjustScore', teamId: 'A', amount: -200, reason: 'incorrect' },
    { type: 'addTimerSeconds', seconds: 5 },
    { type: 'setFinalWager', teamId: 'A', amount: 1500 },
    { type: 'revealFinalAnswer', teamId: null },
    { type: 'judgeResponse', teamId: 'A', isCorrect: true },
  ]

  it.each(good)('accepts $type', (intent) => {
    expect(parseIntent(intent)).toEqual(intent)
  })

  it.each([
    undefined,
    'startGame',
    { type: 'deleteEverything' },
    { type: 'renameTeam', teamId: 'A' },
    { type: 'adjustScore', teamId: 'A', amount: 1.5, reason: 'correct' },
    { type: 'adjustScore', teamId: 'A', amount: 100, reason: 'undo' },
    { type: 'moveHighlight', direction: 'diagonal' },
    { type: 'highlightTile', position: { column: -1, row: 0 } },
    { type: 'addTimerSeconds', seconds: 10_000 },
    { type: 'removeTeam', teamId: '' },
  ])('rejects %j', (payload) => {
    expect(parseIntent(payload)).toBeUndefined()
  })

  it('drops unknown fields', () => {
    expect(parseIntent({ type: 'startGame', extra: 1 })).toEqual({ type: 'startGame' })
  })
})

describe('parseLogEntry', () => {
  it('accepts a renderer line', () => {
    const entry = { level: 'debug', category: 'control', message: 'tap: Start', team: 'Cats' }
    expect(parseLogEntry(entry)).toEqual(entry)
  })

  it('rejects bad levels, categories and oversized messages', () => {
    expect(parseLogEntry({ level: 'loud', category: 'control', message: 'x' })).toBeUndefined()
    expect(parseLogEntry({ level: 'info', category: 'phone', message: 'x' })).toBeUndefined()
    const message = 'x'.repeat(RENDERER_LOG_MAX_LENGTH + 1)
    expect(parseLogEntry({ level: 'info', category: 'control', message })).toBeUndefined()
  })
})

describe('parseQuestionId', () => {
  it('accepts an id and rejects anything else', () => {
    expect(parseQuestionId('ABC')).toBe('ABC')
    expect(parseQuestionId(5)).toBeUndefined()
    expect(parseQuestionId('')).toBeUndefined()
  })
})

describe('parseEditorSaveRequest', () => {
  const draft = makeTestDraft('Trivia Night', new Uint8Array([1, 2, 3]))

  it('accepts a full game with a picture', () => {
    const parsed = parseEditorSaveRequest({ draft, format: 'package' })
    expect(parsed?.draft.title).toBe('Trivia Night')
    expect(parsed?.draft.round1Categories[1]?.questions[3]?.image?.data).toEqual(
      new Uint8Array([1, 2, 3]),
    )
    expect(parsed && 'suggestedFilename' in parsed).toBe(false)
  })

  it.each([
    ['a missing category', { ...draft, round1Categories: draft.round1Categories.slice(1) }],
    ['a huge title', { ...draft, title: 'x'.repeat(EDITOR_TEXT_MAX_LENGTH + 1) }],
    ['a fractional value', { ...draft, round2Values: [1.5, 2, 3, 4, 5] }],
  ])('rejects %s', (_name, bad) => {
    expect(parseEditorSaveRequest({ draft: bad, format: 'json' })).toBeUndefined()
  })

  it('rejects an unknown format', () => {
    expect(parseEditorSaveRequest({ draft, format: 'zip' })).toBeUndefined()
  })
})

describe('parseEditorOpenRequest', () => {
  it('accepts each kind and rejects others', () => {
    expect(parseEditorOpenRequest({ kind: 'new' })).toEqual({ kind: 'new' })
    expect(parseEditorOpenRequest({ kind: 'file', force: true })).toEqual({
      kind: 'file',
      force: true,
    })
    expect(parseEditorOpenRequest({ kind: 'builtIn', gameId: '', force: false })).toBeUndefined()
    expect(parseEditorOpenRequest({ kind: 'path', path: '/etc/passwd' })).toBeUndefined()
  })
})

describe('parseUndoMenuState', () => {
  it('accepts the editor’s undo state', () => {
    expect(parseUndoMenuState({ canUndo: true, canRedo: false, undoName: 'Edit Clue' })).toEqual({
      canUndo: true,
      canRedo: false,
      undoName: 'Edit Clue',
    })
  })

  it('rejects wrong types and overlong names', () => {
    expect(parseUndoMenuState({ canUndo: 'yes', canRedo: false })).toBeUndefined()
    expect(
      parseUndoMenuState({ canUndo: true, canRedo: false, undoName: 'x'.repeat(101) }),
    ).toBeUndefined()
  })
})

describe('parseBoardOpenAnswer', () => {
  it('accepts a known choice', () => {
    expect(parseBoardOpenAnswer({ id: 3, choice: 'play' })).toEqual({ id: 3, choice: 'play' })
  })

  it('rejects unknown choices and ids', () => {
    expect(parseBoardOpenAnswer({ id: 3, choice: 'delete' })).toBeUndefined()
    expect(parseBoardOpenAnswer({ id: -1, choice: 'cancel' })).toBeUndefined()
    expect(parseBoardOpenAnswer({ id: 1.5, choice: 'cancel' })).toBeUndefined()
  })
})
