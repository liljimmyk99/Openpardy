// The editor's undo and redo (Macpardy `EditorUndoController` on the window's undo manager).
// Every change to the draft is recorded; typing in one field within a second is one step.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BoardDraft } from '../../../core/board/boardDraft'
import { EditorUndoController } from '../../../core/board/editorUndoController'
import { EDITOR_CHANGE_TITLE_KEY } from '../../../core/board/editorUndoHistory'
import { t } from '../../i18n/t'
import { useLog } from '../../logging/LogContext'

const clock = { now: () => Date.now() }

export interface EditorUndo {
  /** The step Undo reverts, by name, or undefined when there's none. */
  readonly undoName: string | undefined
  readonly redoName: string | undefined
  readonly undo: () => void
  readonly redo: () => void
  /** Starts over from a newly loaded draft with nothing to undo. */
  readonly reset: (draft: BoardDraft) => void
  /** Ends the current step (another round or clue was opened). */
  readonly closeStep: () => void
}

export function useEditorUndo(
  draft: BoardDraft | undefined,
  apply: (draft: BoardDraft) => void,
): EditorUndo {
  const logger = useLog()
  const controller = useRef<EditorUndoController>(undefined)
  const [names, setNames] = useState<{ undo?: string; redo?: string }>({})

  const refreshNames = useCallback(() => {
    const current = controller.current
    const undoKind = current?.undoChange?.kind
    const redoKind = current?.redoChange?.kind
    const next = {
      ...(undoKind === undefined ? {} : { undo: t(EDITOR_CHANGE_TITLE_KEY[undoKind]) }),
      ...(redoKind === undefined ? {} : { redo: t(EDITOR_CHANGE_TITLE_KEY[redoKind]) }),
    }
    setNames((previous) =>
      previous.undo === next.undo && previous.redo === next.redo ? previous : next,
    )
  }, [])

  useEffect(() => {
    if (draft === undefined) return
    controller.current ??= new EditorUndoController(draft, { clock, log: logger })
    controller.current.draftChanged(draft)
    refreshNames()
  }, [draft, logger, refreshNames])

  // Nothing to undo once the editor closes.
  useEffect(
    () => () => {
      controller.current?.clearStack()
    },
    [],
  )

  const move = useCallback(
    (how: 'undo' | 'redo') => {
      const restored = how === 'undo' ? controller.current?.undo() : controller.current?.redo()
      if (restored !== undefined) apply(restored)
      refreshNames()
    },
    [apply, refreshNames],
  )

  const undo = useCallback(() => {
    move('undo')
  }, [move])
  const redo = useCallback(() => {
    move('redo')
  }, [move])
  const reset = useCallback(
    (next: BoardDraft) => {
      if (controller.current === undefined) {
        controller.current = new EditorUndoController(next, { clock, log: logger })
      } else {
        controller.current.reset(next)
      }
      refreshNames()
    },
    [logger, refreshNames],
  )
  const closeStep = useCallback(() => {
    controller.current?.closeStep()
  }, [])

  // Stable between renders, so effects that use it don't re-run on every edit.
  return useMemo(
    () => ({ undoName: names.undo, redoName: names.redo, undo, redo, reset, closeStep }),
    [names, undo, redo, reset, closeStep],
  )
}
