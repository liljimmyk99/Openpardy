// Opens a board from anywhere (Macpardy `BoardOpenCoordinator`): File ▸ Import Board…, Open
// Recent, or the OS (double-click, a drop on the Dock or taskbar icon, a path on the command
// line). It asks whether to play or edit the board, and checks first before a game in progress
// or unsaved edits in the editor are replaced. The questions are shown by the Control window
// (`BoardOpenDialogs`), so they work on the launch screen and during a game.
//
// No Electron here: the dialogs, file reads and windows are injected.

import path from 'node:path'
import { makeBoards, type BoardDraft } from '../../core/board/boardDraft'
import type { Logger } from '../../core/logging/logger'
import type { OpenpardyBoard } from '../../core/model/board'
import type { BoardOpenAnswer, BoardOpenPrompt } from '../../shared/ipc'
import { errorText, loadProblemItems } from '../ipc/loadProblems'
import { fileKind, loadBoardDraft, loadGame, splitFileName, type LoadDeps } from './BoardLoader'
import type { RecentBoards } from './RecentBoards'

export interface BoardOpenDeps {
  readonly recents: RecentBoards
  readonly loadDeps: LoadDeps
  readonly log: Logger
  readonly readFile: (filePath: string) => Promise<Uint8Array>
  /** Whether the file is still there and readable; a missing one leaves Open Recent. */
  readonly isReadable: (filePath: string) => Promise<boolean>
  /** Shows the Import Board… picker; undefined when cancelled. */
  readonly pickFile: () => Promise<string | undefined>
  readonly isGameRunning: () => boolean
  /** Ends any game in progress and starts one with `boards`. */
  readonly startGame: (boards: OpenpardyBoard[]) => void
  readonly editorHasUnsavedEdits: () => boolean
  /** Queues `draft` for the editor and shows it. */
  readonly openInEditor: (draft: BoardDraft) => void
  /** Shows a question (or the load error) in the Control window. */
  readonly prompt: (prompt: BoardOpenPrompt) => void
}

type Pending =
  | { readonly kind: 'choose'; readonly id: number; readonly filePath: string }
  | {
      readonly kind: 'confirmReplace'
      readonly id: number
      readonly filePath: string
      readonly boards: OpenpardyBoard[]
    }
  | {
      readonly kind: 'confirmDiscardEdits'
      readonly id: number
      readonly filePath: string
      readonly draft: BoardDraft
    }

export class BoardOpenCoordinator {
  #pending: Pending | undefined
  #nextId = 1

  constructor(private readonly deps: BoardOpenDeps) {}

  /** The open question, to show again in a Control window that has just loaded. */
  get currentPrompt(): BoardOpenPrompt | undefined {
    const pending = this.#pending
    return pending === undefined
      ? undefined
      : { kind: pending.kind, id: pending.id, fileName: path.basename(pending.filePath) }
  }

  /** File ▸ Import Board…: pick a file, then ask Play or Edit. */
  async requestImport(): Promise<void> {
    this.deps.log.state('Board import requested')
    const filePath = await this.deps.pickFile()
    if (filePath === undefined) {
      this.deps.log.debug('nav: Import Board picker cancelled')
      return
    }
    this.open(filePath)
  }

  /** Asks what to do with `filePath`: play it or edit it. */
  open(filePath: string): void {
    this.#set({ kind: 'choose', id: this.#nextId++, filePath })
  }

  /** The Control window's answer. Answers to a question that's no longer open are ignored. */
  async answer(answer: BoardOpenAnswer): Promise<void> {
    const pending = this.#pending
    if (pending === undefined || pending.id !== answer.id) return
    this.#set(undefined)
    if (answer.choice === 'cancel') {
      this.deps.log.debug(`nav: board open cancelled (${path.basename(pending.filePath)})`)
      return
    }
    switch (pending.kind) {
      case 'choose':
        if (answer.choice === 'play') await this.#play(pending.filePath)
        else if (answer.choice === 'edit') await this.#edit(pending.filePath)
        return
      case 'confirmReplace':
        if (answer.choice === 'confirm') await this.#begin(pending.boards, pending.filePath)
        return
      case 'confirmDiscardEdits':
        if (answer.choice === 'confirm') await this.#openInEditor(pending.draft, pending.filePath)
        return
    }
  }

  // MARK: Play

  async #play(filePath: string): Promise<void> {
    let boards: OpenpardyBoard[]
    try {
      boards = await this.#boardsForPlay(filePath)
    } catch (error) {
      await this.#fail(filePath, error)
      return
    }
    if (this.deps.isGameRunning()) {
      this.#set({ kind: 'confirmReplace', id: this.#nextId++, filePath, boards })
    } else {
      await this.#begin(boards, filePath)
    }
  }

  async #begin(boards: OpenpardyBoard[], filePath: string): Promise<void> {
    this.deps.log.info(`Opened ${path.basename(filePath)} to play`)
    await this.deps.recents.note(filePath)
    this.deps.startGame(boards)
  }

  /**
   * `.openpardy`, `.macpardy` and `.json` boards play as they are. CSV and plain ZIP files go
   * through the editor's loader first, as in Macpardy.
   */
  async #boardsForPlay(filePath: string): Promise<OpenpardyBoard[]> {
    const fileName = path.basename(filePath)
    const { extension, title } = splitFileName(fileName)
    const bytes = await this.deps.readFile(filePath)
    const kind = fileKind(extension)
    const viaEditor = kind === undefined || kind === 'csv' || extension.toLowerCase() === 'zip'
    // The draft loader also reports an unsupported type in the usual words.
    if (viaEditor) {
      return makeBoards(loadBoardDraft(bytes, fileName, this.deps.loadDeps), this.deps.loadDeps)
    }
    return [...loadGame(bytes, kind, title, this.deps.loadDeps).boards]
  }

  // MARK: Edit

  /** Opens the board in the editor. A game in progress is never touched. */
  async #edit(filePath: string): Promise<void> {
    let draft: BoardDraft
    try {
      draft = loadBoardDraft(
        await this.deps.readFile(filePath),
        path.basename(filePath),
        this.deps.loadDeps,
      )
    } catch (error) {
      await this.#fail(filePath, error)
      return
    }
    if (this.deps.editorHasUnsavedEdits()) {
      this.#set({ kind: 'confirmDiscardEdits', id: this.#nextId++, filePath, draft })
    } else {
      await this.#openInEditor(draft, filePath)
    }
  }

  async #openInEditor(draft: BoardDraft, filePath: string): Promise<void> {
    this.deps.log.info(`Opened ${path.basename(filePath)} for editing`)
    await this.deps.recents.note(filePath)
    this.deps.openInEditor(draft)
  }

  // MARK: Errors and state

  async #fail(filePath: string, error: unknown): Promise<void> {
    const fileName = path.basename(filePath)
    this.deps.log.error(`Can't open ${fileName}: ${errorText(error)}`)
    // A file that has moved or can't be read shouldn't stay in Open Recent.
    if (!(await this.deps.isReadable(filePath))) await this.deps.recents.remove(filePath)
    this.deps.prompt({ kind: 'loadError', fileName, problems: loadProblemItems(fileName, error) })
  }

  #set(pending: Pending | undefined): void {
    const name = (value: Pending | undefined) =>
      value === undefined ? 'nil' : `${value.kind} ${path.basename(value.filePath)}`
    this.deps.log.change('BoardOpenCoordinator.pending', name(this.#pending), name(pending))
    this.#pending = pending
    const prompt = this.currentPrompt
    if (prompt !== undefined) this.deps.prompt(prompt)
  }
}
