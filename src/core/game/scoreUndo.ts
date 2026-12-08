// Undo and redo of score changes (Edit menu). Only scores can be undone; moving between clues
// or rounds can't. Plain data, so main can name the Edit menu items from it.

import type { TranslationKey } from '../i18n/translator'

export type ScoreUndoName = Extract<
  TranslationKey,
  'undo.award_points' | 'undo.deduct_points' | 'undo.reset_score'
>

/** One step: undoing it sets `teamId`'s score back to `restoreTo`. */
export interface ScoreStep {
  readonly teamId: string
  readonly restoreTo: number
  readonly name: ScoreUndoName
}

/** Why a step is being recorded: a new change, or the inverse of an undo or redo. */
export type ScoreStepSource = 'change' | 'undo' | 'redo'

export class ScoreUndoHistory {
  private undoSteps: ScoreStep[] = []
  private redoSteps: ScoreStep[] = []

  get canUndo(): boolean {
    return this.undoSteps.length > 0
  }

  get canRedo(): boolean {
    return this.redoSteps.length > 0
  }

  get undoName(): ScoreUndoName | undefined {
    return this.undoSteps.at(-1)?.name
  }

  get redoName(): ScoreUndoName | undefined {
    return this.redoSteps.at(-1)?.name
  }

  /**
   * Records the step that puts a change back. A new change clears the redo steps; the inverse
   * of an undo becomes a redo step, and the inverse of a redo an undo step.
   */
  record(step: ScoreStep, source: ScoreStepSource): void {
    if (source === 'undo') {
      this.redoSteps.push(step)
      return
    }
    this.undoSteps.push(step)
    if (source === 'change') this.redoSteps = []
  }

  takeUndo(): ScoreStep | undefined {
    return this.undoSteps.pop()
  }

  takeRedo(): ScoreStep | undefined {
    return this.redoSteps.pop()
  }

  /** Forgets every step, so an undo can't change a score from an earlier round or game. */
  clear(): void {
    this.undoSteps = []
    this.redoSteps = []
  }
}
