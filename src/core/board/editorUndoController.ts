// The editor's undo and redo stacks (Macpardy `EditorUndoController` on the window's
// `UndoManager`). Each step restores a whole draft; `EditorUndoHistory` decides when an edit
// starts a step and what it's called. The editor window drives it from ⌘Z / ⇧⌘Z and its
// Undo / Redo buttons; menus route here too once they exist (#8).

import type { Clock } from '../util/clock'
import type { Logger } from '../logging/logger'
import type { BoardDraft } from './boardDraft'
import { describeChange, EditorUndoHistory, type EditorChange } from './editorUndoHistory'

interface UndoStep {
  /** The draft to put back. */
  readonly restore: BoardDraft
  /** The draft the opposite action puts back. */
  readonly other: BoardDraft
  readonly change: EditorChange
}

export interface EditorUndoDeps {
  readonly clock: Clock
  readonly log: Logger
}

export class EditorUndoController {
  private history: EditorUndoHistory
  private undoSteps: UndoStep[] = []
  private redoSteps: UndoStep[] = []

  constructor(
    draft: BoardDraft,
    private readonly deps: EditorUndoDeps,
  ) {
    this.history = new EditorUndoHistory(draft)
  }

  get canUndo(): boolean {
    return this.undoSteps.length > 0
  }

  get canRedo(): boolean {
    return this.redoSteps.length > 0
  }

  /** The change the next undo reverts, to name it. */
  get undoChange(): EditorChange | undefined {
    return this.undoSteps.at(-1)?.change
  }

  get redoChange(): EditorChange | undefined {
    return this.redoSteps.at(-1)?.change
  }

  /** Starts over from `draft` with empty stacks (a different board was loaded). */
  reset(draft: BoardDraft): void {
    this.clearStack()
    this.history = new EditorUndoHistory(draft)
  }

  /** Drops every step, e.g. when the editor closes. */
  clearStack(): void {
    this.undoSteps = []
    this.redoSteps = []
  }

  /** Ends the current step so the next edit starts a new one. */
  closeStep(): void {
    this.history.closeStep()
  }

  /** Call whenever the editor's contents change. */
  draftChanged(draft: BoardDraft): void {
    const decision = this.history.record(draft, this.deps.clock.now())
    if (decision.kind !== 'newStep') return
    // Where the edit was, never what was typed; later keystrokes merge into this step.
    this.deps.log.state(`Editor edit: ${describeChange(decision.change)}`)
    this.undoSteps.push({ restore: decision.before, other: draft, change: decision.change })
    this.redoSteps = []
  }

  /** Undoes the last step and returns the draft to show, or nothing when there's none. */
  undo(): BoardDraft | undefined {
    return this.move(this.undoSteps, this.redoSteps, 'undo')
  }

  /** Redoes the last undone step and returns the draft to show. */
  redo(): BoardDraft | undefined {
    return this.move(this.redoSteps, this.undoSteps, 'redo')
  }

  private move(from: UndoStep[], to: UndoStep[], how: 'undo' | 'redo'): BoardDraft | undefined {
    const step = from.pop()
    if (step === undefined) return undefined
    this.deps.log.state(`Editor ${how}: ${describeChange(step.change)}`)
    this.history.applied(step.restore)
    to.push({ restore: step.other, other: step.restore, change: step.change })
    return step.restore
  }
}
