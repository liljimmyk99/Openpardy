import { describe, expect, it } from 'vitest'
import type { AppIntent } from '../../shared/ipc'
import { parseIntent, parseLogEntry, parseQuestionId, RENDERER_LOG_MAX_LENGTH } from './schemas'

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
