// Port of Macpardy's EditorUndoControllerTests and EditorUndoLoggingTests.
import { describe, expect, it } from 'vitest'
import { testTranslate as t } from '../game/testing'
import { captureLogs } from '../logging/captureLogs'
import { createLogger, discardLogs } from '../logging/logger'
import { makeDraft } from '../model/boardDefaults'
import { fixedClock } from '../util/clock'
import { sequentialIds } from '../util/ids'
import type { BoardDraft } from './boardDraft'
import { draftsEqual } from './draftEquality'
import type { DraftQuestion } from './draftModels'
import { EditorUndoController } from './editorUndoController'
import { EDITOR_CHANGE_TITLE_KEY } from './editorUndoHistory'

function makeController() {
  const clock = fixedClock(1_000_000)
  const editor = { draft: makeDraft({ t, newId: sequentialIds() }) }
  const controller = new EditorUndoController(editor.draft, {
    clock,
    log: createLogger('control', { clock, sink: discardLogs }),
  })
  /** Makes a change the way the editor does, then reports it. */
  const edit = (change: (draft: BoardDraft) => BoardDraft) => {
    editor.draft = change(editor.draft)
    controller.draftChanged(editor.draft)
    clock.advance(5000) // each edit is its own step
  }
  const apply = (draft: BoardDraft | undefined) => {
    if (draft !== undefined) editor.draft = draft
  }
  return { editor, controller, edit, apply }
}

function editQuestion(
  round: 'round1Categories',
  category: number,
  row: number,
  change: (q: DraftQuestion) => DraftQuestion,
) {
  return (draft: BoardDraft): BoardDraft => ({
    ...draft,
    [round]: draft[round].map((c, ci) =>
      ci !== category
        ? c
        : { ...c, questions: c.questions.map((q, qi) => (qi === row ? change(q) : q)) },
    ),
  })
}

const toggleDailyDouble = editQuestion('round1Categories', 0, 0, (q) => ({
  ...q,
  isDailyDouble: !q.isDailyDouble,
}))

describe('EditorUndoControllerTests', () => {
  it('undo then redo restores the draft and names the step', () => {
    const { editor, controller, edit, apply } = makeController()
    const original = editor.draft
    edit(toggleDailyDouble)
    const edited = editor.draft
    expect(t(EDITOR_CHANGE_TITLE_KEY[controller.undoChange?.kind ?? 'edit'])).toBe(
      'Toggle Daily Double',
    )

    apply(controller.undo())
    expect(draftsEqual(editor.draft, original)).toBe(true)
    expect(t(EDITOR_CHANGE_TITLE_KEY[controller.redoChange?.kind ?? 'edit'])).toBe(
      'Toggle Daily Double',
    )

    apply(controller.redo())
    expect(draftsEqual(editor.draft, edited)).toBe(true)
  })

  it('undo does not record itself', () => {
    const { editor, controller, edit, apply } = makeController()
    edit((draft) => ({ ...draft, title: 'New title' }))
    apply(controller.undo())
    // The editor reports the restored draft; it must not add a step.
    controller.draftChanged(editor.draft)
    expect(controller.canUndo).toBe(false)
    expect(controller.canRedo).toBe(true)
  })

  it('a new edit clears redo', () => {
    const { controller, edit, apply } = makeController()
    edit((draft) => ({ ...draft, title: 'One' }))
    apply(controller.undo())
    edit((draft) => ({ ...draft, title: 'Two' }))
    expect(controller.canRedo).toBe(false)
  })

  it('clear stack drops everything', () => {
    const { controller, edit } = makeController()
    edit((draft) => ({ ...draft, title: 'New title' }))
    controller.clearStack()
    expect(controller.canUndo).toBe(false)
  })

  it('reset starts from the new draft', () => {
    const { editor, controller, edit } = makeController()
    edit((draft) => ({ ...draft, title: 'New title' }))
    const other = { ...makeDraft({ t, newId: sequentialIds('11111111') }), title: 'Loaded board' }
    editor.draft = other
    controller.reset(other)
    expect(controller.canUndo).toBe(false)
    controller.draftChanged(other)
    expect(controller.canUndo).toBe(false)
  })
})

describe('EditorUndoLoggingTests', () => {
  it('edits, undo and redo log the field, not the text', () => {
    const { controller, edit } = makeController()
    const log = captureLogs(() => {
      edit(
        editQuestion('round1Categories', 1, 2, (q) => ({
          ...q,
          clue: 'A secret clue nobody may log',
        })),
      )
      edit(toggleDailyDouble)
      controller.undo()
      controller.redo()
    })
    expect(log.messages).toEqual([
      'state: Editor edit: editClue r1.c1.q2.clue',
      'state: Editor edit: toggleDailyDouble r1.c0.q0.dd',
      'state: Editor undo: toggleDailyDouble r1.c0.q0.dd',
      'state: Editor redo: toggleDailyDouble r1.c0.q0.dd',
    ])
    expect(log.messages.some((message) => message.includes('secret'))).toBe(false)
  })
})
