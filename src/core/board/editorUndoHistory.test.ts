// Port of Macpardy's EditorUndoHistoryTests.
import { describe, expect, it } from 'vitest'
import { testTranslate as t } from '../game/testing'
import { makeDraft } from '../model/boardDefaults'
import { sequentialIds } from '../util/ids'
import type { BoardDraft } from './boardDraft'
import type { DraftQuestion } from './draftModels'
import { editorChangeBetween, EditorUndoHistory, type EditorChangeKind } from './editorUndoHistory'

const t0 = 1_000_000

const start = (): BoardDraft => makeDraft({ t, newId: sequentialIds() })

/** A copy of `draft` with one round-1 or round-2 question changed. */
function withQuestion(
  draft: BoardDraft,
  round: 1 | 2,
  category: number,
  row: number,
  edit: (question: DraftQuestion) => DraftQuestion,
): BoardDraft {
  const key = round === 1 ? 'round1Categories' : 'round2Categories'
  return {
    ...draft,
    [key]: draft[key].map((c, ci) =>
      ci !== category
        ? c
        : { ...c, questions: c.questions.map((q, qi) => (qi === row ? edit(q) : q)) },
    ),
  }
}

describe('EditorUndoHistoryTests', () => {
  it('unchanged draft is ignored', () => {
    const draft = start()
    const history = new EditorUndoHistory(draft)
    expect(history.record({ ...draft }, t0)).toEqual({ kind: 'ignore' })
  })

  it('changes are named by what changed', () => {
    const draft = start()
    const name = (changed: BoardDraft): EditorChangeKind => editorChangeBetween(draft, changed).kind
    expect(name({ ...draft, title: `${draft.title}x` })).toBe('editTitle')
    expect(name({ ...draft, round2Title: `${draft.round2Title}x` })).toBe('renameRound')
    expect(
      name({
        ...draft,
        round1Categories: draft.round1Categories.map((c, i) =>
          i === 0 ? { ...c, title: `${c.title}x` } : c,
        ),
      }),
    ).toBe('editCategory')
    expect(name(withQuestion(draft, 1, 1, 2, (q) => ({ ...q, clue: `${q.clue}x` })))).toBe(
      'editClue',
    )
    expect(name(withQuestion(draft, 1, 1, 2, (q) => ({ ...q, response: `${q.response}x` })))).toBe(
      'editAnswer',
    )
    expect(
      name({ ...draft, round2Values: draft.round2Values.map((v, i) => (i === 0 ? v + 100 : v)) }),
    ).toBe('changeValue')
    expect(
      name(withQuestion(draft, 1, 0, 0, (q) => ({ ...q, isDailyDouble: !q.isDailyDouble }))),
    ).toBe('toggleDailyDouble')
    expect(name(withQuestion(draft, 1, 0, 0, (q) => ({ ...q, image: { path: 'a.png' } })))).toBe(
      'addImage',
    )
    expect(
      name({
        ...draft,
        finalOpenpardy: { ...draft.finalOpenpardy, clue: `${draft.finalOpenpardy.clue}x` },
      }),
    ).toBe('editClue')
  })

  it('removing an image is named remove', () => {
    const withImage = withQuestion(start(), 1, 0, 0, (q) => ({ ...q, image: { path: 'a.png' } }))
    const without = withQuestion(withImage, 1, 0, 0, (q) => ({
      value: q.value,
      clue: q.clue,
      response: q.response,
      isDailyDouble: q.isDailyDouble,
    }))
    expect(editorChangeBetween(withImage, without).kind).toBe('removeImage')
  })

  it('typing in one field merges into one step', () => {
    const first = start()
    const history = new EditorUndoHistory(first)
    const decision = history.record({ ...first, title: 'A' }, t0)
    expect(decision.kind).toBe('newStep')
    if (decision.kind !== 'newStep') return
    expect(decision.change.kind).toBe('editTitle')
    expect(decision.before).toBe(first)

    expect(history.record({ ...first, title: 'AB' }, t0 + 500)).toEqual({ kind: 'merge' })
    // The window is measured from the latest keystroke.
    expect(history.record({ ...first, title: 'ABC' }, t0 + 1400)).toEqual({ kind: 'merge' })
  })

  it('pause starts a new step', () => {
    const first = start()
    const history = new EditorUndoHistory(first)
    history.record({ ...first, title: 'A' }, t0)
    expect(history.record({ ...first, title: 'AB' }, t0 + 2000).kind).toBe('newStep')
  })

  it('different field starts a new step', () => {
    const first = start()
    const history = new EditorUndoHistory(first)
    const one = withQuestion(first, 1, 0, 0, (q) => ({ ...q, clue: `${q.clue}x` }))
    history.record(one, t0)
    const two = withQuestion(one, 1, 0, 1, (q) => ({ ...q, clue: `${q.clue}x` }))
    expect(history.record(two, t0 + 100).kind).toBe('newStep')
  })

  it('closing the step starts a new one', () => {
    const first = start()
    const history = new EditorUndoHistory(first)
    history.record({ ...first, title: 'A' }, t0)
    history.closeStep()
    expect(history.record({ ...first, title: 'AB' }, t0 + 100).kind).toBe('newStep')
  })

  it('applied draft is not recorded again', () => {
    const first = start()
    const history = new EditorUndoHistory(first)
    history.record({ ...first, title: 'A' }, t0)
    history.applied(first) // an undo put the old draft back
    expect(history.record(first, t0 + 100)).toEqual({ kind: 'ignore' })
  })
})
