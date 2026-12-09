import { describe, expect, it } from 'vitest'
import { testTranslate as t } from '../../../core/game/testing'
import { makeDraft } from '../../../core/model/boardDefaults'
import { unfilledFields } from '../../../core/board/unfilledField'
import { sequentialIds } from '../../../core/util/ids'
import {
  hasUnsavedEdits,
  newImagePath,
  questionAt,
  saveFormat,
  tileStatus,
  unfilledAlertLines,
  unfilledBreakdown,
  updateCategoryTitle,
  updateQuestion,
  withoutImage,
  withRoundTitle,
} from './boardEditor.helpers'

const newDraft = () => makeDraft({ t, newId: sequentialIds() })

describe('board editor helpers', () => {
  it('updates one question and leaves the rest', () => {
    const draft = newDraft()
    const at = { round: 1 as const, category: 2, row: 3 }
    const edited = updateQuestion(draft, at, (q) => ({ ...q, clue: 'New' }))
    expect(questionAt(edited, at)?.clue).toBe('New')
    expect(edited.round1Categories).toBe(draft.round1Categories)
    expect(questionAt(edited, { ...at, row: 2 })).toBe(questionAt(draft, { ...at, row: 2 }))
  })

  it('renames categories and rounds', () => {
    const draft = newDraft()
    expect(updateCategoryTitle(draft, 0, 4, 'Rivers').round1Categories[4]?.title).toBe('Rivers')
    expect(withRoundTitle(draft, 2, 'Last').finalTitle).toBe('Last')
    expect(withRoundTitle(draft, 1, 'Two').round2Title).toBe('Two')
  })

  it('names tile states', () => {
    const draft = newDraft()
    const at = { round: 0 as const, category: 0, row: 0 }
    const fields = unfilledFields(draft, t)
    const question = questionAt(draft, at)
    if (question === undefined) throw new Error('missing question')
    expect(tileStatus(question, fields, at)).toBe('defaultText')
    expect(tileStatus({ ...question, response: ' ' }, fields, at)).toBe('incomplete')
    const filled = updateQuestion(draft, at, (q) => ({ ...q, clue: 'A', response: 'B' }))
    expect(
      tileStatus({ ...question, clue: 'A', response: 'B' }, unfilledFields(filled, t), at),
    ).toBe('complete')
  })

  it('saves new games as packages and edits as JSON unless they have pictures', () => {
    const draft = newDraft()
    expect(saveFormat(draft, false)).toBe('package')
    expect(saveFormat(draft, true)).toBe('json')
    const withPicture = updateQuestion(draft, { round: 0, category: 0, row: 0 }, (q) => ({
      ...q,
      image: { path: 'images/a.png', data: new Uint8Array([1]) },
    }))
    expect(saveFormat(withPicture, true)).toBe('package')
    const missingPicture = updateQuestion(draft, { round: 0, category: 0, row: 0 }, (q) => ({
      ...q,
      image: { path: 'images/a.png' },
    }))
    expect(saveFormat(missingPicture, true)).toBe('json')
    const first = questionAt(draft, { round: 0, category: 0, row: 0 })
    if (first === undefined) throw new Error('missing question')
    expect(withoutImage({ ...first, image: { path: 'x' } })).not.toHaveProperty('image')
  })

  it('counts only edits of existing boards as unsaved', () => {
    const draft = newDraft()
    expect(hasUnsavedEdits({ ...draft, title: 'X' }, undefined)).toBe(false)
    expect(hasUnsavedEdits(draft, draft)).toBe(false)
    expect(hasUnsavedEdits({ ...draft, title: 'X' }, draft)).toBe(true)
  })

  it('writes the summary and warning texts', () => {
    const fields = unfilledFields(newDraft(), t)
    expect(unfilledBreakdown(fields, t)).toBe('Game: 1 · Round 1: 67 · Round 2: 67 · Final: 3')
    const lines = unfilledAlertLines(fields, t)
    expect(lines[0]).toBe('138 fields still have default text')
    expect(lines[1]).toBe('• Game title: 1')
    expect(lines).toHaveLength(1 + 12 + 1)
    expect(lines.at(-1)).toBe('…and 4 more places')
    expect(unfilledAlertLines(fields.slice(0, 1), t)).toEqual([
      '1 field still has default text',
      '• Game title: 1',
    ])
  })

  it('names new pictures by a lowercase uuid', () => {
    expect(newImagePath('ABC-DEF', 'png')).toBe('images/abc-def.png')
  })
})
