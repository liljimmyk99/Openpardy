// Owns the running game in main (PORTING.md D2; Macpardy `MacpardyApp`'s game wiring): the
// `GameStore`, whether a game is selected, the auto-save, the walkthrough, and the sound cues
// for each phase. Windows see it only through `AppView` snapshots and send `AppIntent`s.
// Buzzer wiring (phones, wagers and answers from phones) joins here in #5.

import { commandAvailability } from '../../core/game/commandAvailability'
import { GameStore, type GameStoreDeps, type GameStoreState } from '../../core/game/gameStore'
import { currentBoard, type Game } from '../../core/model/game'
import type { OpenpardyBoard } from '../../core/model/board'
import { phaseLabel, type GamePhase } from '../../core/model/phase'
import type { Question } from '../../core/model/question'
import type { GameSnapshot } from '../../core/model/snapshot'
import { describe } from '../../core/logging/verbose'
import { soundCueEntering } from '../../core/sound/soundCue'
import type { SoundSink } from '../../core/sound/soundEffect'
import {
  WalkthroughCoordinator,
  type WalkthroughSeenStore,
} from '../../core/walkthrough/coordinator'
import type { AppIntent, AppView, SavedGameSummary, SoundCommand } from '../../shared/ipc'
import { AutoSaver, type SnapshotSink } from './AutoSaver'

export interface SaveStoreLike extends SnapshotSink {
  load(): Promise<GameSnapshot | undefined>
  clear(): Promise<void>
}

export interface GameHostDeps extends Omit<GameStoreDeps, 'sound'> {
  readonly saveStore: SaveStoreLike
  /** Sends a sound command to the Control window. */
  readonly sound: (command: SoundCommand) => void
  /** The boards of a built-in game. @throws when it doesn't load. */
  readonly loadBuiltIn: (gameId: string) => Promise<readonly OpenpardyBoard[]>
  readonly showDisplay: () => void
  readonly walkthroughSeen: WalkthroughSeenStore
}

type Listener = (view: AppView) => void

/** The resume banner's text values for a save. */
export function savedGameSummary(snapshot: GameSnapshot): SavedGameSummary {
  return {
    roundTitle: currentBoard(snapshot.game)?.title ?? '',
    round: snapshot.game.currentRound,
    roundCount: snapshot.game.rounds.length,
    teamCount: snapshot.game.teams.length,
  }
}

/** The question without its picture's bytes; windows fetch those once, by id. */
function withoutImageData(question: Question): Question {
  if (question.image?.data === undefined) return question
  return { ...question, image: { path: question.image.path } }
}

function gameWithoutImageData(game: Game): Game {
  return {
    ...game,
    rounds: game.rounds.map((board) => ({
      ...board,
      categories: board.categories.map((category) => ({
        ...category,
        questions: category.questions.map(withoutImageData),
      })),
    })),
  }
}

export class GameHost {
  readonly store: GameStore
  readonly walkthrough: WalkthroughCoordinator
  readonly #deps: GameHostDeps
  readonly #listeners = new Set<Listener>()
  readonly #autoSaver: AutoSaver
  #hasSelectedGame = false
  #savedSnapshot: GameSnapshot | undefined
  #lastPhase: GamePhase
  #strippedFor: Game | undefined
  #stripped: Game | undefined

  constructor(deps: GameHostDeps) {
    this.#deps = deps
    const sound: SoundSink = {
      play: (effect, fromSeconds = 0) => {
        deps.sound({ kind: 'play', effect, fromSeconds })
      },
      stop: (effect) => {
        deps.sound({ kind: 'stop', effect })
      },
    }
    this.store = new GameStore({ ...deps, sound })
    this.#lastPhase = this.store.phase
    this.walkthrough = new WalkthroughCoordinator(
      deps.walkthroughSeen,
      () => !this.#hasSelectedGame,
      deps.log,
    )
    this.#autoSaver = new AutoSaver(
      (listener) => this.store.onSave(listener),
      deps.saveStore,
      deps.scheduler,
    )
    this.store.subscribe(() => {
      this.#phaseMayHaveChanged()
      this.#broadcast()
    })
    this.walkthrough.onChange(() => {
      this.#broadcast()
    })
  }

  get hasSelectedGame(): boolean {
    return this.#hasSelectedGame
  }

  /** Reads the auto-save for the launch screen and shows the walkthrough on first launch. */
  async start(): Promise<void> {
    this.#savedSnapshot = await this.#deps.saveStore.load()
    this.walkthrough.presentIfFirstRun()
    this.#broadcast()
  }

  /** Calls `listener` with the view now and after every change. */
  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener)
    listener(this.view())
    return () => this.#listeners.delete(listener)
  }

  view(): AppView {
    const state = this.store.getState()
    return {
      hasSelectedGame: this.#hasSelectedGame,
      game: this.#stripImages(state),
      availability: commandAvailability({
        phase: state.phase,
        hasSelectedGame: this.#hasSelectedGame,
        // No phones until #5.
        buzzersEnabled: false,
      }),
      savedGame:
        !this.#hasSelectedGame && this.#savedSnapshot !== undefined
          ? savedGameSummary(this.#savedSnapshot)
          : undefined,
      walkthroughPresented: this.walkthrough.isPresented,
    }
  }

  /** The encoded bytes of a question's picture, from any round. */
  questionImage(questionId: string): Uint8Array | undefined {
    for (const board of this.store.game.rounds) {
      for (const category of board.categories) {
        const question = category.questions.find((candidate) => candidate.id === questionId)
        if (question) return question.image?.data
      }
    }
    return undefined
  }

  /**
   * Starts a new game with `boards` (Macpardy `startGame(with:)`). A running game is ended
   * first, without asking: the windows confirm before they get here.
   */
  startGame(boards: readonly OpenpardyBoard[]): void {
    if (this.#hasSelectedGame) {
      this.#deps.sound({ kind: 'stopAll' })
      this.#setSelected(false, 'replaced by a new game')
    }
    // A new game replaces the save at its first action past setup.
    this.#savedSnapshot = undefined
    this.store.loadGame(boards)
    this.#setSelected(true, 'new game')
  }

  /** Resumes the auto-saved game. */
  resumeSavedGame(): void {
    const snapshot = this.#savedSnapshot
    if (snapshot === undefined || this.#hasSelectedGame) return
    this.store.restore(snapshot)
    this.#savedSnapshot = undefined
    this.#setSelected(true, 'resumed')
  }

  async discardSavedGame(): Promise<void> {
    this.#savedSnapshot = undefined
    this.#broadcast()
    await this.#deps.saveStore.clear()
  }

  async playBuiltIn(gameId: string): Promise<void> {
    if (this.#hasSelectedGame) return
    const boards = await this.#deps.loadBuiltIn(gameId)
    this.startGame(boards)
  }

  /**
   * Complete Game (Macpardy `completeGame()`): ends the game and returns both windows to their
   * start screens in one change, then clears the save.
   */
  async completeGame(): Promise<void> {
    if (!this.#hasSelectedGame) return
    this.#autoSaver.cancelPending()
    this.#hasSelectedGame = false
    this.#savedSnapshot = undefined
    this.store.endGame()
    this.#deps.log.change('App.hasSelectedGame', true, false, { reason: 'game completed' })
    this.#deps.sound({ kind: 'stopAll' })
    this.#broadcast()
    await this.#deps.saveStore.clear()
  }

  /** Runs one intent from a window. */
  async dispatch(intent: AppIntent): Promise<void> {
    const store = this.store
    switch (intent.type) {
      case 'playBuiltIn':
        return this.playBuiltIn(intent.gameId)
      case 'resumeSavedGame':
        this.resumeSavedGame()
        return
      case 'discardSavedGame':
        return this.discardSavedGame()
      case 'completeGame':
        return this.completeGame()
      case 'showDisplay':
        this.#deps.showDisplay()
        return
      case 'requestWalkthrough':
        this.walkthrough.request()
        return
      case 'finishWalkthrough':
        this.walkthrough.finish()
        return
      case 'addTeam':
        store.addTeam()
        return
      case 'removeTeam':
        store.removeTeam(intent.teamId)
        return
      case 'renameTeam':
        store.renameTeam(intent.teamId, intent.name)
        return
      case 'setTeamColor':
        store.setTeamColor(intent.teamId, intent.color)
        return
      case 'startGame':
        store.startGame()
        return
      case 'selectQuestion':
        store.selectQuestion(intent.questionId, intent.categoryTitle)
        return
      case 'moveHighlight':
        store.moveHighlight(intent.direction)
        return
      case 'highlightTile':
        store.highlightTile(intent.position)
        return
      case 'openHighlightedQuestion':
        store.openHighlightedQuestion()
        return
      case 'finishBoardIntro':
        store.finishBoardIntro()
        return
      case 'advanceRound':
        store.advanceRound()
        return
      case 'showFinalOpenpardy':
        store.showFinalOpenpardy()
        return
      case 'submitDailyDoubleWager':
        store.submitDailyDoubleWager(intent.teamId, intent.wager)
        return
      case 'revealAnswer':
        store.revealAnswer()
        return
      case 'showBoard':
        store.showBoard()
        return
      case 'judgeResponse':
        store.judgeResponse(intent.teamId, intent.isCorrect)
        return
      case 'adjustScore':
        store.adjustScore(intent.teamId, intent.amount, intent.reason)
        // Macpardy plays the wrong-answer sound from the score buttons.
        if (intent.reason === 'incorrect') {
          this.#deps.sound({ kind: 'play', effect: 'incorrect', fromSeconds: 0 })
        }
        return
      case 'resetScore':
        store.resetScore(intent.teamId)
        return
      case 'undoScore':
        store.undoScore()
        return
      case 'redoScore':
        store.redoScore()
        return
      case 'startTimer':
        store.startTimer()
        return
      case 'pauseTimer':
        store.pauseTimer()
        return
      case 'toggleTimer':
        store.toggleTimer()
        return
      case 'resetTimer':
        store.resetTimer()
        return
      case 'addTimerSeconds':
        store.addTimerSeconds(intent.seconds)
        return
      case 'setFinalWager':
        store.setFinalWager(intent.teamId, intent.amount)
        return
      case 'clearFinalWager':
        store.clearFinalWager(intent.teamId)
        return
      case 'revealFinalOpenpardyQuestion':
        store.revealFinalOpenpardyQuestion()
        return
      case 'revealFinalAnswer':
        store.revealFinalAnswer(intent.teamId ?? undefined)
        return
    }
  }

  dispose(): void {
    this.#autoSaver.dispose()
    this.#listeners.clear()
  }

  #setSelected(selected: boolean, reason: string): void {
    if (this.#hasSelectedGame === selected) return
    this.#deps.log.change('App.hasSelectedGame', this.#hasSelectedGame, selected, { reason })
    this.#hasSelectedGame = selected
    if (selected) this.#handlePhase(this.store.phase)
    this.#broadcast()
  }

  #phaseMayHaveChanged(): void {
    const phase = this.store.phase
    if (phase === this.#lastPhase) return
    this.#lastPhase = phase
    if (this.#hasSelectedGame) this.#handlePhase(phase)
  }

  /** Macpardy `SoundPlayer.handle(phase:)`: stop the warning, set the music, play the cue. */
  #handlePhase(phase: GamePhase): void {
    this.#lastPhase = phase
    const cue = soundCueEntering(phase)
    this.#deps.log.debug(`state: Sound cue for ${describe(phaseLabel(phase))}`)
    this.#deps.sound({ kind: 'stop', effect: 'timer_warning' })
    this.#deps.sound({ kind: 'music', on: cue.playsMusic })
    if (cue.effect !== undefined) {
      this.#deps.sound({ kind: 'play', effect: cue.effect, fromSeconds: 0 })
    }
  }

  #stripImages(state: GameStoreState): GameStoreState {
    if (this.#strippedFor !== state.game || this.#stripped === undefined) {
      this.#strippedFor = state.game
      this.#stripped = gameWithoutImageData(state.game)
    }
    return {
      ...state,
      game: this.#stripped,
      currentQuestion: state.currentQuestion && withoutImageData(state.currentQuestion),
    }
  }

  #broadcast(): void {
    if (this.#listeners.size === 0) return
    const view = this.view()
    for (const listener of this.#listeners) listener(view)
  }
}
