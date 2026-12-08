import { describe, expect, it } from 'vitest'
import { ScoreUndoHistory } from './scoreUndo'

describe('ScoreUndoHistory', () => {
  it('moves steps between undo and redo', () => {
    const history = new ScoreUndoHistory()
    history.record({ teamId: 'A', restoreTo: 0, name: 'undo.award_points' }, 'change')
    expect(history.canUndo).toBe(true)
    expect(history.undoName).toBe('undo.award_points')

    const step = history.takeUndo()
    expect(step?.restoreTo).toBe(0)
    history.record({ teamId: 'A', restoreTo: 400, name: 'undo.award_points' }, 'undo')
    expect(history.canUndo).toBe(false)
    expect(history.redoName).toBe('undo.award_points')

    history.takeRedo()
    history.record({ teamId: 'A', restoreTo: 0, name: 'undo.award_points' }, 'redo')
    expect(history.canUndo).toBe(true)
    expect(history.canRedo).toBe(false)
  })

  it('a new change clears redo, a redo does not', () => {
    const history = new ScoreUndoHistory()
    history.record({ teamId: 'A', restoreTo: 1, name: 'undo.reset_score' }, 'undo')
    history.record({ teamId: 'A', restoreTo: 2, name: 'undo.award_points' }, 'redo')
    expect(history.canRedo).toBe(true)
    history.record({ teamId: 'A', restoreTo: 3, name: 'undo.deduct_points' }, 'change')
    expect(history.canRedo).toBe(false)
  })

  it('clear forgets everything', () => {
    const history = new ScoreUndoHistory()
    history.record({ teamId: 'A', restoreTo: 1, name: 'undo.reset_score' }, 'change')
    history.record({ teamId: 'A', restoreTo: 1, name: 'undo.reset_score' }, 'undo')
    history.clear()
    expect(history.canUndo).toBe(false)
    expect(history.canRedo).toBe(false)
  })
})
