// Port of Macpardy's UnfilledFieldTests.
import { describe, expect, it } from 'vitest'
import { testTranslate as t } from '../game/testing'
import { gameTitle, makeDraft } from '../model/boardDefaults'
import { sequentialIds } from '../util/ids'
import type { BoardDraft } from './boardDraft'
import {
  containsField,
  fieldArea,
  fieldCountInRound,
  fieldLocation,
  groupedByArea,
  isUnfilled,
  unfilledFields,
} from './unfilledField'

const newDraft = (): BoardDraft => makeDraft({ t, newId: sequentialIds() })
const fieldsOf = (draft: BoardDraft) => unfilledFields(draft, t)

describe('UnfilledFieldTests', () => {
  it('untouched draft has every field unfilled', () => {
    // game title + 2 round titles + 12 categories + 60 clues + 60 answers + 3 final
    expect(fieldsOf(newDraft())).toHaveLength(1 + 2 + 12 + 60 + 60 + 3)
  })

  it('editing a field clears it and reverting brings it back', () => {
    const draft = newDraft()
    const all = fieldsOf(draft).length

    const edited = { ...draft, title: 'Trivia Night' }
    expect(fieldsOf(edited)).toHaveLength(all - 1)
    expect(containsField(fieldsOf(edited), 'gameTitle')).toBe(false)

    expect(fieldsOf({ ...edited, title: gameTitle(t) })).toHaveLength(all)
  })

  it('whitespace is ignored and empty counts', () => {
    const draft = newDraft()
    expect(containsField(fieldsOf({ ...draft, title: 'Real' }), 'gameTitle')).toBe(false)
    expect(containsField(fieldsOf({ ...draft, title: `  ${gameTitle(t)}\n` }), 'gameTitle')).toBe(
      true,
    )
    expect(containsField(fieldsOf({ ...draft, title: '   ' }), 'gameTitle')).toBe(true)
    expect(isUnfilled('', 'x')).toBe(true)
  })

  it('clue and answer are tracked separately', () => {
    const draft = newDraft()
    const round2Categories = draft.round2Categories.map((category, c) =>
      c !== 3
        ? category
        : {
            ...category,
            questions: category.questions.map((question, q) =>
              q === 1 ? { ...question, clue: 'What is a clue?' } : question,
            ),
          },
    )
    const fields = fieldsOf({ ...draft, round2Categories })
    expect(containsField(fields, 'clue', { round: 1, category: 3, row: 1 })).toBe(false)
    expect(containsField(fields, 'answer', { round: 1, category: 3, row: 1 })).toBe(true)
    expect(containsField(fields, 'clue', { round: 0, category: 3, row: 1 })).toBe(true)
  })

  it('final fields', () => {
    const fields = fieldsOf({
      ...newDraft(),
      finalOpenpardy: { category: 'Rivers', clue: 'Longest river', response: '' },
    })
    expect(containsField(fields, 'finalCategory', { round: 2 })).toBe(false)
    expect(containsField(fields, 'finalClue', { round: 2 })).toBe(false)
    expect(containsField(fields, 'finalAnswer', { round: 2 })).toBe(true)
  })

  it('locations and grouping name the round and category', () => {
    const fields = fieldsOf(newDraft())
    const clue = fields.find(
      (field) =>
        field.kind === 'clue' && field.round === 1 && field.category === 1 && field.row === 2,
    )
    expect(clue).toBeDefined()
    if (clue === undefined) return
    expect(fieldLocation(clue, t)).toBe('Round 2, category 2, $1200 clue')
    expect(fieldArea(clue, t)).toBe('Round 2, category 2')

    const groups = groupedByArea(fields, t)
    // Game title, 2 round titles, 12 categories, and Final.
    expect(groups).toHaveLength(1 + 2 + 12 + 1)
    expect(groups.find((group) => group.area === 'Round 1, category 1')?.count).toBe(1 + 5 + 5)
  })

  it('per-round counts', () => {
    const fields = fieldsOf(newDraft())
    expect(fieldCountInRound(fields, 2)).toBe(3)
    expect(fieldCountInRound(fields, 0)).toBe(1 + 6 + 60)
  })
})
