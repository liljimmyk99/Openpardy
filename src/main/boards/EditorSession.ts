// Passes work between the launch screen, the editor window and the app (Macpardy
// `BoardEditorSession`): a board waiting for the editor, the boards the user chose to play after
// saving, whether the editor has unsaved edits, and the "save before closing?" handshake.
// No Electron here: the window and quit wiring live in `editorWindowGuard.ts`.

import { trimmedTitle } from '../../core/board/boardDraft'
import type { Logger } from '../../core/logging/logger'
import type { OpenpardyBoard } from '../../core/model/board'
import type { EditorCloseReason, EditorLoad } from '../../shared/ipc'

export class EditorSession {
  #pending: EditorLoad | undefined
  #hasUnsavedEdits = false
  #lastSaved: readonly OpenpardyBoard[] | undefined
  #closeRequest: EditorCloseReason | undefined
  #onQuitDecision: ((proceed: boolean) => void) | undefined

  constructor(private readonly log: Logger) {}

  /** Queues `draft` for the editor. */
  edit(load: EditorLoad): void {
    const saveAs =
      load.suggestedFilename === undefined ? '' : ` (save as ${load.suggestedFilename})`
    this.log.state(
      `EditorSession: board '${trimmedTitle(load.draft)}' queued for the editor${saveAs}`,
    )
    this.#pending = load
  }

  /** Hands the queued board to the editor, once. */
  takePending(): EditorLoad | undefined {
    const pending = this.#pending
    this.#pending = undefined
    return pending
  }

  /** Whether an edited board has changes that haven't been saved. Kept up to date by the editor. */
  get hasUnsavedEdits(): boolean {
    return this.#hasUnsavedEdits
  }

  setUnsavedEdits(value: boolean): void {
    this.log.change('EditorSession.hasUnsavedEdits', this.#hasUnsavedEdits, value)
    this.#hasUnsavedEdits = value
  }

  /** The boards of the last save, for Play Now. */
  noteSaved(boards: readonly OpenpardyBoard[]): void {
    this.#lastSaved = boards
  }

  takeSavedBoards(): readonly OpenpardyBoard[] | undefined {
    const boards = this.#lastSaved
    this.#lastSaved = undefined
    return boards
  }

  get closeRequest(): EditorCloseReason | undefined {
    return this.#closeRequest
  }

  /**
   * Asks the editor to prompt about unsaved edits. Returns false if a prompt is already showing.
   * `onQuitDecision` is told the answer when the request is a quit.
   */
  requestClose(reason: EditorCloseReason, onQuitDecision?: (proceed: boolean) => void): boolean {
    if (this.#closeRequest !== undefined) return false
    this.log.change('EditorSession.closeRequest', undefined, reason)
    this.#closeRequest = reason
    this.#onQuitDecision = onQuitDecision
    return true
  }

  /** Ends the pending request; `proceed` is whether the close or quit goes ahead. */
  finishClose(proceed: boolean): EditorCloseReason | undefined {
    const request = this.#closeRequest
    this.log.state(`EditorSession: ${request ?? 'close'} ${proceed ? 'goes ahead' : 'cancelled'}`)
    this.#closeRequest = undefined
    if (proceed) this.setUnsavedEdits(false)
    const decide = this.#onQuitDecision
    this.#onQuitDecision = undefined
    decide?.(proceed)
    return request
  }

  /** The editor window went away: nothing is pending on it any more. */
  editorClosed(): void {
    this.setUnsavedEdits(false)
    if (this.#closeRequest !== undefined) this.finishClose(true)
  }
}
