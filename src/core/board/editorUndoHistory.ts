// How the board editor's changes group into undo steps (Macpardy `EditorUndoHistory`):
// what each change is called and whether it continues the step before it.

import type { TranslationKey } from '../i18n/translator'
import type { BoardDraft } from './boardDraft'
import { draftsEqual, imagesEqual } from './draftEquality'
import type { DraftCategory } from './draftModels'

export type EditorChangeKind =
  | 'editTitle'
  | 'renameRound'
  | 'editCategory'
  | 'editClue'
  | 'editAnswer'
  | 'changeValue'
  | 'toggleDailyDouble'
  | 'addImage'
  | 'removeImage'
  /** A change that isn't one of the above (e.g. several fields at once). */
  | 'edit'

/** Localization key of each step's name, as shown next to Undo / Redo. */
export const EDITOR_CHANGE_TITLE_KEY: Readonly<Record<EditorChangeKind, TranslationKey>> = {
  editTitle: 'undo.edit_title',
  renameRound: 'undo.rename_round',
  editCategory: 'undo.edit_category',
  editClue: 'undo.edit_clue',
  editAnswer: 'undo.edit_answer',
  changeValue: 'undo.change_value',
  toggleDailyDouble: 'undo.toggle_daily_double',
  addImage: 'undo.add_image',
  removeImage: 'undo.remove_image',
  edit: 'undo.edit',
}

/** Typed into a text field. */
export function isTypingChange(kind: EditorChangeKind): boolean {
  return ['editTitle', 'renameRound', 'editCategory', 'editClue', 'editAnswer'].includes(kind)
}

/** What a single edit changed, and where (`r1.c2.q3.clue`). Never the text. */
export interface EditorChange {
  readonly kind: EditorChangeKind
  readonly target: string
}

const change = (kind: EditorChangeKind, target: string): EditorChange => ({ kind, target })

export const sameChange = (a: EditorChange, b: EditorChange): boolean =>
  a.kind === b.kind && a.target === b.target

/** "editClue r1.c2.q3.clue": the kind and field, never the text. */
export function describeChange(value: EditorChange): string {
  return value.target === '' ? value.kind : `${value.kind} ${value.target}`
}

const sameNumbers = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index])

function categoryChange(
  old: readonly DraftCategory[],
  now: readonly DraftCategory[],
  round: string,
): EditorChange | undefined {
  if (old.length !== now.length) return change('edit', round)
  for (const [c, before] of old.entries()) {
    const after = now[c]
    if (after === undefined) continue
    if (before.title !== after.title) return change('editCategory', `${round}.c${c}.title`)
    if (before.questions.length !== after.questions.length) return change('edit', `${round}.c${c}`)
    for (const [q, was] of before.questions.entries()) {
      const is = after.questions[q]
      if (is === undefined) continue
      const target = `${round}.c${c}.q${q}`
      if (was.clue !== is.clue) return change('editClue', `${target}.clue`)
      if (was.response !== is.response) return change('editAnswer', `${target}.response`)
      if (was.isDailyDouble !== is.isDailyDouble) {
        return change('toggleDailyDouble', `${target}.dd`)
      }
      if (!imagesEqual(was.image, is.image)) {
        return change(is.image === undefined ? 'removeImage' : 'addImage', `${target}.image`)
      }
    }
  }
  return undefined
}

/** Names the first difference between two drafts. */
export function editorChangeBetween(old: BoardDraft, now: BoardDraft): EditorChange {
  if (old.title !== now.title) return change('editTitle', 'title')

  if (old.round1Title !== now.round1Title) return change('renameRound', 'r1.title')
  if (old.round2Title !== now.round2Title) return change('renameRound', 'r2.title')
  if (old.finalTitle !== now.finalTitle) return change('renameRound', 'final.title')

  if (!sameNumbers(old.round1Values, now.round1Values)) return change('changeValue', 'r1.values')
  if (!sameNumbers(old.round2Values, now.round2Values)) return change('changeValue', 'r2.values')

  const categories =
    categoryChange(old.round1Categories, now.round1Categories, 'r1') ??
    categoryChange(old.round2Categories, now.round2Categories, 'r2')
  if (categories !== undefined) return categories

  if (old.finalOpenpardy.category !== now.finalOpenpardy.category) {
    return change('editCategory', 'final.category')
  }
  if (old.finalOpenpardy.clue !== now.finalOpenpardy.clue) return change('editClue', 'final.clue')
  if (old.finalOpenpardy.response !== now.finalOpenpardy.response) {
    return change('editAnswer', 'final.response')
  }
  return change('edit', '')
}

/** Edits to the same field within this long of each other are one step. */
export const MERGE_WINDOW_MS = 1000

export type UndoDecision =
  /** Nothing changed, or the change was an undo or redo being applied. */
  | { readonly kind: 'ignore' }
  /** Continues the step before it. */
  | { readonly kind: 'merge' }
  /** Starts a step that undoes back to `before`. */
  | { readonly kind: 'newStep'; readonly change: EditorChange; readonly before: BoardDraft }

/** Tracks the editor's draft and groups edits into undo steps. */
export class EditorUndoHistory {
  private currentDraft: BoardDraft
  private lastChange: EditorChange | undefined
  private lastChangeAt: number | undefined

  constructor(draft: BoardDraft) {
    this.currentDraft = draft
  }

  /** The draft as of the last recorded change. */
  get current(): BoardDraft {
    return this.currentDraft
  }

  /** Records that the editor now holds `draft`, at `nowMs`. */
  record(draft: BoardDraft, nowMs: number): UndoDecision {
    if (draftsEqual(draft, this.currentDraft)) return { kind: 'ignore' }
    const before = this.currentDraft
    const next = editorChangeBetween(before, draft)
    this.currentDraft = draft

    if (
      this.lastChange !== undefined &&
      this.lastChangeAt !== undefined &&
      sameChange(this.lastChange, next) &&
      nowMs - this.lastChangeAt <= MERGE_WINDOW_MS
    ) {
      this.lastChangeAt = nowMs
      return { kind: 'merge' }
    }
    this.lastChange = next
    this.lastChangeAt = nowMs
    return { kind: 'newStep', change: next, before }
  }

  /** Notes that an undo or redo put `draft` in the editor. The next edit starts a new step. */
  applied(draft: BoardDraft): void {
    this.currentDraft = draft
    this.closeStep()
  }

  /** Ends the current step, e.g. when the user moves to another field. */
  closeStep(): void {
    this.lastChange = undefined
    this.lastChangeAt = undefined
  }
}
