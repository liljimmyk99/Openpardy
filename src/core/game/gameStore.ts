// The game's state and rules (Macpardy `GameState`). Main owns one `GameStore`; windows render
// its state and send intents that map 1:1 to the methods here. Time, ids, text, settings,
// logging and sound are injected, so the rules run and test anywhere.

import {
  FINAL_ANSWER_MAX_LENGTH,
  normalizeFinalAnswer,
  type FinalAnswerWindow,
} from '../buzzer/finalAnswerBook'
import type { Translate } from '../i18n/translator'
import type { Logger } from '../logging/logger'
import { lengthOf, logLabel } from '../logging/verbose'
import type { OpenpardyBoard } from '../model/board'
import {
  isOpen,
  moveHighlight as nextHighlight,
  positionLabel,
  questionAt,
  samePosition,
  type BoardDirection,
  type BoardPosition,
} from '../model/boardNavigator'
import { sampleBoard } from '../model/fixtures'
import { currentBoard, type Game } from '../model/game'
import { isFinalPhase, phaseLabel, type GamePhase } from '../model/phase'
import { makeQuestion, type Question } from '../model/question'
import { makeResponseCountdown, type ResponseCountdown } from '../model/responseCountdown'
import { describeRound } from '../model/round'
import { SNAPSHOT_SCHEMA_VERSION, type GameSnapshot } from '../model/snapshot'
import {
  defaultNewTeams,
  makeTeam,
  nextColor,
  TEAM_COLOR_OPTIONS,
  TEAM_MAX_COUNT,
  type Team,
} from '../model/team'
import { clampTeamName, type GameSettings } from '../settings/appSettings'
import type { SoundSink } from '../sound/soundEffect'
import { prefixGraphemes } from '../text/graphemes'
import type { Clock } from '../util/clock'
import type { IdGenerator } from '../util/ids'
import type { Scheduler } from '../util/scheduler'
import { isFinalEligible, maxFinalWager } from './finalRules'
import { GameTimer, type GameTimerState } from './gameTimer'
import { clueLabel, roundLabel, scoreSummary, teamLabel } from './labels'
import { ScoreUndoHistory, type ScoreStepSource, type ScoreUndoName } from './scoreUndo'

export interface GameStoreDeps {
  readonly clock: Clock
  readonly scheduler: Scheduler
  readonly newId: IdGenerator
  readonly t: Translate
  /** Where timer lengths and default teams come from. Read on every use. */
  readonly settings: GameSettings
  /** The `control` logger. */
  readonly log: Logger
  readonly sound: SoundSink
}

export interface GameStoreInit {
  readonly rounds?: readonly OpenpardyBoard[]
  readonly currentRound?: number
  readonly teams?: readonly Team[]
  readonly phase?: GamePhase
}

/** Why a score changed, for the log. */
export type ScoreReason = 'correct' | 'incorrect' | 'hostEdit' | 'reset' | 'undo' | 'redo'

const SCORE_REASON_TEXT: Record<ScoreReason, string> = {
  correct: 'correct',
  incorrect: 'incorrect',
  /** The host's +/- buttons, outside judging a clue. */
  hostEdit: 'host edit',
  reset: 'reset',
  undo: 'undo',
  redo: 'redo',
}

/** Everything a window draws, as one immutable value. */
export interface GameStoreState {
  readonly game: Game
  readonly phase: GamePhase
  readonly currentQuestion: Question | undefined
  readonly currentCategoryTitle: string | undefined
  readonly boardIntroPending: boolean
  readonly highlightedTile: BoardPosition | undefined
  readonly timer: GameTimerState
  readonly responseTimer: GameTimerState
  readonly responseCountdown: ResponseCountdown | undefined
  readonly dailyDoubleTeamId: string | undefined
  readonly dailyDoubleWager: number
  readonly finalOpenpardyWagers: Readonly<Record<string, number>>
  readonly finalOpenpardyAnswers: Readonly<Record<string, string>>
  readonly finalOpenpardyRevealedTeamId: string | undefined
  readonly finalAnswerWindow: FinalAnswerWindow
  readonly canUndoScore: boolean
  readonly canRedoScore: boolean
  readonly undoScoreName: string | undefined
  readonly redoScoreName: string | undefined
}

function withoutKey<V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([candidate]) => candidate !== key))
}

export class GameStore {
  private readonly deps: GameStoreDeps
  private readonly log: Logger

  private gameValue: Game
  private phaseValue: GamePhase
  private currentQuestionValue: Question | undefined
  private currentCategoryTitleValue: string | undefined
  private boardIntroPendingValue = false
  private highlightedTileValue: BoardPosition | undefined
  private answeringTeamIdValue: string | undefined
  private dailyDoubleTeamIdValue: string | undefined
  private dailyDoubleWagerValue = 0
  private finalWagers: Readonly<Record<string, number>> = {}
  private finalAnswers: Readonly<Record<string, string>> = {}
  private finalRevealedTeamIdValue: string | undefined

  /** The question timer. */
  readonly timer: GameTimer
  /** Counts down the answering team's time after a phone buzz wins. */
  readonly responseTimer: GameTimer

  private readonly scoreUndo = new ScoreUndoHistory()
  private readonly changeListeners = new Set<() => void>()
  private readonly saveListeners = new Set<(snapshot: GameSnapshot) => void>()
  private batchDepth = 0
  private dirty = false

  constructor(deps: GameStoreDeps, init: GameStoreInit = {}) {
    this.deps = deps
    this.log = deps.log
    this.gameValue = {
      rounds: init.rounds ?? [sampleBoard(deps.newId)],
      currentRound: init.currentRound ?? 0,
      teams: init.teams ?? defaultNewTeams(deps),
    }
    this.phaseValue = init.phase ?? 'setup'
    const timerDeps = {
      clock: deps.clock,
      scheduler: deps.scheduler,
      log: deps.log,
      sound: deps.sound,
    }
    this.timer = new GameTimer('Question timer', this.timerSecondsFor(this.phaseValue), timerDeps)
    this.responseTimer = new GameTimer('Response timer', deps.settings.responseSeconds(), timerDeps)
    const onTimerChange = () => {
      this.batch(() => {
        this.dirty = true
      })
    }
    this.timer.onChange(onTimerChange)
    this.responseTimer.onChange(onTimerChange)
  }

  /** A store resuming a saved game (Macpardy `GameState(from:)`). */
  static fromSnapshot(deps: GameStoreDeps, snapshot: GameSnapshot): GameStore {
    const store = new GameStore(deps, {
      rounds: snapshot.game.rounds,
      currentRound: snapshot.game.currentRound,
      teams: snapshot.game.teams,
      phase: snapshot.phase,
    })
    store.dailyDoubleTeamIdValue = snapshot.dailyDoubleTeamId
    store.dailyDoubleWagerValue = snapshot.dailyDoubleWager
    store.finalWagers = { ...snapshot.finalOpenpardyWagers }
    store.finalAnswers = { ...(snapshot.finalOpenpardyAnswers ?? {}) }
    store.finalRevealedTeamIdValue = snapshot.finalOpenpardyRevealedTeamId
    store.currentCategoryTitleValue = snapshot.currentCategoryTitle
    store.currentQuestionValue = store.findInCurrentBoard(snapshot.currentQuestionId)
    return store
  }

  // MARK: - Reading

  get game(): Game {
    return this.gameValue
  }

  get phase(): GamePhase {
    return this.phaseValue
  }

  get currentQuestion(): Question | undefined {
    return this.currentQuestionValue
  }

  get currentCategoryTitle(): string | undefined {
    return this.currentCategoryTitleValue
  }

  /**
   * True from the start of a round until its first clue is picked, so the Display plays the
   * board intro. Not saved: a resumed game shows its board straight away.
   */
  get boardIntroPending(): boolean {
    return this.boardIntroPendingValue
  }

  /**
   * The tile the host picked with the arrow keys or the mouse, shown on the Control and the
   * Display. It stays put after its clue is played (and is drawn only on open tiles), so the
   * next arrow press starts from where the host was. Not saved.
   */
  get highlightedTile(): BoardPosition | undefined {
    return this.highlightedTileValue
  }

  /** The team that buzzed in and hasn't been judged yet. */
  get answeringTeamId(): string | undefined {
    return this.answeringTeamIdValue
  }

  get dailyDoubleTeamId(): string | undefined {
    return this.dailyDoubleTeamIdValue
  }

  get dailyDoubleWager(): number {
    return this.dailyDoubleWagerValue
  }

  /** Wagers by team id. A missing team hasn't wagered yet. */
  get finalOpenpardyWagers(): Readonly<Record<string, number>> {
    return this.finalWagers
  }

  /** Answers typed on the phones, by team id. Missing means no answer. */
  get finalOpenpardyAnswers(): Readonly<Record<string, string>> {
    return this.finalAnswers
  }

  /**
   * The team whose answer and wager the Display is showing, after the correct response is
   * revealed. The host shows one team at a time.
   */
  get finalOpenpardyRevealedTeamId(): string | undefined {
    return this.finalRevealedTeamIdValue
  }

  /** The team the Display is spotlighting, if it still exists. */
  get finalOpenpardyRevealedTeam(): Team | undefined {
    const id = this.finalRevealedTeamIdValue
    if (this.phaseValue !== 'finalOpenpardyAnswer' || id === undefined) return undefined
    return this.findTeam(id)
  }

  /** How long a team has to answer after buzzing in (Settings › Game), in seconds. */
  get responseSeconds(): number {
    return this.deps.settings.responseSeconds()
  }

  /** The answering team and its time left, while a team is answering. */
  get responseCountdown(): ResponseCountdown | undefined {
    const teamId = this.answeringTeamIdValue
    if (teamId === undefined) return undefined
    return makeResponseCountdown(
      teamId,
      this.responseTimer.remainingSeconds,
      this.responseTimer.startingSeconds,
    )
  }

  /**
   * Phones can type answers while the Final clue is up and its timer has time left. They lock
   * when the timer runs out (and reopen if the host adds time or resets it) and stay locked
   * once the correct response is revealed. Closed everywhere else.
   */
  get finalAnswerWindow(): FinalAnswerWindow {
    switch (this.phaseValue) {
      case 'finalOpenpardyQuestion':
        return this.timer.isExpired ? 'locked' : 'open'
      case 'finalOpenpardyAnswer':
        return 'locked'
      default:
        return 'closed'
    }
  }

  /** Max wager per team (its score), used to validate wagers from phones. */
  get finalWagerLimits(): Readonly<Record<string, number>> {
    return Object.fromEntries(
      this.gameValue.teams.map((team) => [team.id, this.maxFinalWager(team)]),
    )
  }

  get canUndoScore(): boolean {
    return this.scoreUndo.canUndo
  }

  get canRedoScore(): boolean {
    return this.scoreUndo.canRedo
  }

  /** The Edit menu's name for the next undo ("Award Points"), if any. */
  get undoScoreName(): string | undefined {
    const name = this.scoreUndo.undoName
    return name && this.deps.t(name)
  }

  get redoScoreName(): string | undefined {
    const name = this.scoreUndo.redoName
    return name && this.deps.t(name)
  }

  getState(): GameStoreState {
    return {
      game: this.gameValue,
      phase: this.phaseValue,
      currentQuestion: this.currentQuestionValue,
      currentCategoryTitle: this.currentCategoryTitleValue,
      boardIntroPending: this.boardIntroPendingValue,
      highlightedTile: this.highlightedTileValue,
      timer: this.timer.state(),
      responseTimer: this.responseTimer.state(),
      responseCountdown: this.responseCountdown,
      dailyDoubleTeamId: this.dailyDoubleTeamIdValue,
      dailyDoubleWager: this.dailyDoubleWagerValue,
      finalOpenpardyWagers: this.finalWagers,
      finalOpenpardyAnswers: this.finalAnswers,
      finalOpenpardyRevealedTeamId: this.finalRevealedTeamIdValue,
      finalAnswerWindow: this.finalAnswerWindow,
      canUndoScore: this.canUndoScore,
      canRedoScore: this.canRedoScore,
      undoScoreName: this.undoScoreName,
      redoScoreName: this.redoScoreName,
    }
  }

  /** What an auto-save writes (Macpardy `GameSnapshot(from:)`). */
  makeSnapshot(): GameSnapshot {
    const answers = this.finalAnswers
    return {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      savedAt: new Date(this.deps.clock.now()).toISOString(),
      game: this.gameValue,
      phase: this.phaseValue,
      ...(this.currentQuestionValue ? { currentQuestionId: this.currentQuestionValue.id } : {}),
      ...(this.currentCategoryTitleValue === undefined
        ? {}
        : { currentCategoryTitle: this.currentCategoryTitleValue }),
      ...(this.dailyDoubleTeamIdValue === undefined
        ? {}
        : { dailyDoubleTeamId: this.dailyDoubleTeamIdValue }),
      dailyDoubleWager: this.dailyDoubleWagerValue,
      finalOpenpardyWagers: this.finalWagers,
      ...(Object.keys(answers).length === 0 ? {} : { finalOpenpardyAnswers: answers }),
      ...(this.finalRevealedTeamIdValue === undefined
        ? {}
        : { finalOpenpardyRevealedTeamId: this.finalRevealedTeamIdValue }),
    }
  }

  // MARK: - Listening

  /** Called once after each intent (and timer change) that changed anything. */
  subscribe(listener: () => void): () => void {
    this.changeListeners.add(listener)
    return () => this.changeListeners.delete(listener)
  }

  /**
   * Called with a snapshot after every action once past setup. Main debounces these and writes
   * the save.
   */
  onSave(listener: (snapshot: GameSnapshot) => void): () => void {
    this.saveListeners.add(listener)
    return () => this.saveListeners.delete(listener)
  }

  // MARK: - Game flow

  restore(snapshot: GameSnapshot): void {
    this.batch(() => {
      this.log.state(
        `GameState restored from save: ${snapshot.game.rounds.length} rounds, ${snapshot.game.teams.length} teams, phase ${snapshot.phase}`,
      )
      this.clearScoreUndo()
      this.setGame(snapshot.game)
      this.setPhase(snapshot.phase)
      this.setDailyDoubleTeam(snapshot.dailyDoubleTeamId)
      this.setDailyDoubleWager(snapshot.dailyDoubleWager)
      this.finalWagers = { ...snapshot.finalOpenpardyWagers }
      this.finalAnswers = { ...(snapshot.finalOpenpardyAnswers ?? {}) }
      this.setFinalRevealedTeam(snapshot.finalOpenpardyRevealedTeamId)
      this.currentCategoryTitleValue = snapshot.currentCategoryTitle
      this.setCurrentQuestion(undefined)
      this.setHighlightedTile(undefined)
      this.cancelResponse()
      this.setCurrentQuestion(this.findInCurrentBoard(snapshot.currentQuestionId))
      this.resetTimer()
    })
  }

  startGame(): void {
    this.batch(() => {
      this.boardIntroPendingValue = true
      this.setPhase('board')
      this.triggerSave()
    })
  }

  /**
   * Opens a clue on the current board: a Daily Double goes to its wager first. Ignored when the
   * id isn't on the current board.
   */
  selectQuestion(questionId: string, categoryTitle: string): void {
    const question = this.findInCurrentBoard(questionId)
    if (!question) return
    this.batch(() => {
      this.cancelResponse()
      this.boardIntroPendingValue = false
      this.markQuestionPlayed(question.id)
      this.setCurrentQuestion(question)
      this.currentCategoryTitleValue = categoryTitle
      if (question.isDailyDouble) {
        this.setDailyDoubleTeam(this.gameValue.teams[0]?.id)
        this.setDailyDoubleWager(Math.max(question.value, 1000))
        this.setPhase('dailyDouble')
      } else {
        this.setDailyDoubleTeam(undefined)
        this.setDailyDoubleWager(0)
        this.setPhase('question')
        this.resetTimer()
      }
      this.triggerSave()
    })
  }

  submitDailyDoubleWager(teamId: string, wager: number): void {
    this.batch(() => {
      this.log.state(`Daily Double wager submitted: ${this.teamLabel(teamId)} $${wager}`, {
        team: this.teamName(teamId),
      })
      this.cancelResponse()
      this.setDailyDoubleTeam(teamId)
      this.setDailyDoubleWager(wager)
      this.setPhase('question')
      this.resetTimer()
      this.triggerSave()
    })
  }

  revealAnswer(): void {
    this.batch(() => {
      this.cancelResponse()
      this.timer.stop()
      this.setPhase(
        this.phaseValue === 'finalOpenpardyQuestion' ? 'finalOpenpardyAnswer' : 'answer',
      )
      this.triggerSave()
    })
  }

  showBoard(): void {
    this.batch(() => {
      this.cancelResponse()
      this.setPhase('board')
      this.setCurrentQuestion(undefined)
      this.currentCategoryTitleValue = undefined
      this.setDailyDoubleTeam(undefined)
      this.setDailyDoubleWager(0)
      this.setFinalRevealedTeam(undefined)
      this.triggerSave()
    })
  }

  /** Moves the board highlight one step, skipping played tiles. */
  moveHighlight(direction: BoardDirection): void {
    const board = currentBoard(this.gameValue)
    if (this.phaseValue !== 'board' || !board) return
    this.batch(() => {
      this.setHighlightedTile(nextHighlight(this.highlightedTileValue, direction, board))
    })
  }

  /**
   * Puts the highlight on a tile, as hovering it on the Control board does. Played tiles and
   * positions off the board are ignored.
   */
  highlightTile(position: BoardPosition): void {
    const board = currentBoard(this.gameValue)
    if (this.phaseValue !== 'board' || !board || !isOpen(position, board)) return
    if (samePosition(position, this.highlightedTileValue)) return
    this.batch(() => {
      this.setHighlightedTile(position)
    })
  }

  /** The Display finished (or skipped) the board intro; it isn't replayed. */
  finishBoardIntro(): void {
    if (!this.boardIntroPendingValue) return
    this.batch(() => {
      this.boardIntroPendingValue = false
      this.markDirty()
    })
  }

  /** Opens the highlighted clue, as clicking its tile does. */
  openHighlightedQuestion(): void {
    const board = currentBoard(this.gameValue)
    const position = this.highlightedTileValue
    if (this.phaseValue !== 'board' || !board || !position || !isOpen(position, board)) return
    const question = questionAt(position, board)
    const category = board.categories[position.column]
    if (!question || !category) return
    this.selectQuestion(question.id, category.title)
  }

  showDailyDouble(): void {
    this.batch(() => {
      this.setPhase('dailyDouble')
      this.triggerSave()
    })
  }

  showFinalOpenpardy(categoryTitle?: string): void {
    this.batch(() => {
      this.cancelResponse()
      const finalBoard = this.gameValue.rounds.find((board) => board.round === 'finalOpenpardy')
      const category = finalBoard?.categories[0]
      const question = category?.questions[0]
      if (category && question) {
        this.currentCategoryTitleValue = category.title
        this.setCurrentQuestion(question)
      } else {
        this.currentCategoryTitleValue =
          categoryTitle ?? this.deps.t('game.final_openpardy.placeholder_category')
        this.setCurrentQuestion(
          makeQuestion({
            id: this.deps.newId(),
            value: 0,
            clue: this.deps.t('game.final_openpardy.placeholder_clue'),
            response: this.deps.t('game.final_openpardy.placeholder_response'),
          }),
        )
      }
      // No wagers or answers yet; a missing wager means the team hasn't bet.
      this.finalWagers = {}
      this.finalAnswers = {}
      this.setFinalRevealedTeam(undefined)
      this.setPhase('finalOpenpardyCategory')
      this.resetTimer()
      this.triggerSave()
    })
  }

  // MARK: - Final wagers

  /** Teams at zero or below can't win points, so they can't wager. */
  isFinalEligible(team: Team): boolean {
    return isFinalEligible(team)
  }

  maxFinalWager(team: Team): number {
    return maxFinalWager(team)
  }

  /** Sets a wager, clamped to the team's range. Ignored (undefined) for excluded teams. */
  setFinalWager(teamId: string, amount: number): number | undefined {
    const team = this.findTeam(teamId)
    if (!team || !this.isFinalEligible(team)) return undefined
    const clamped = Math.min(Math.max(0, amount), this.maxFinalWager(team))
    this.batch(() => {
      this.log.change(`${this.teamLabel(teamId)} Final wager`, this.finalWagers[teamId], clamped, {
        reason: clamped === amount ? undefined : `asked for ${amount}`,
        team: team.name,
      })
      this.finalWagers = { ...this.finalWagers, [teamId]: clamped }
      this.triggerSave()
    })
    return clamped
  }

  clearFinalWager(teamId: string): void {
    this.batch(() => {
      this.log.change(
        `${this.teamLabel(teamId)} Final wager`,
        this.finalWagers[teamId],
        undefined,
        {
          team: this.teamName(teamId),
        },
      )
      this.finalWagers = withoutKey(this.finalWagers, teamId)
      this.triggerSave()
    })
  }

  /** Teams that didn't wager bet everything they have; excluded teams bet 0. */
  applyFinalWagerDefaults(): void {
    this.batch(() => {
      const wagers = { ...this.finalWagers }
      for (const team of this.gameValue.teams) {
        const label = `${this.teamLabel(team.id)} Final wager`
        if (!this.isFinalEligible(team)) {
          this.log.change(label, wagers[team.id], 0, { reason: 'not eligible', team: team.name })
          wagers[team.id] = 0
        } else if (wagers[team.id] === undefined) {
          const all = this.maxFinalWager(team)
          this.log.change(label, undefined, all, { reason: 'no wager: all in', team: team.name })
          wagers[team.id] = all
        }
      }
      this.finalWagers = wagers
      this.dirty = true
    })
  }

  revealFinalOpenpardyQuestion(): void {
    this.batch(() => {
      this.applyFinalWagerDefaults()
      this.setPhase('finalOpenpardyQuestion')
      this.resetTimer()
      this.triggerSave()
    })
  }

  // MARK: - Final answers

  /** Stores an answer a phone sent. Ignored unless answering is open, or when blank. */
  setFinalAnswer(teamId: string, answer: string): void {
    if (this.finalAnswerWindow !== 'open' || !this.findTeam(teamId)) return
    const cleaned = normalizeFinalAnswer(answer)
    if (cleaned === '') return
    const stored = prefixGraphemes(cleaned, FINAL_ANSWER_MAX_LENGTH)
    this.batch(() => {
      // The answer itself is never logged, only its length.
      this.log.state(`${this.teamLabel(teamId)} Final answer saved (${lengthOf(stored)})`, {
        team: this.teamName(teamId),
      })
      this.finalAnswers = { ...this.finalAnswers, [teamId]: stored }
      this.triggerSave()
    })
  }

  /**
   * Shows a team's answer and wager on the Display (undefined hides it). Only after the correct
   * response is revealed, one team at a time.
   */
  revealFinalAnswer(teamId: string | undefined): void {
    if (this.phaseValue !== 'finalOpenpardyAnswer') return
    if (teamId !== undefined && !this.findTeam(teamId)) return
    this.batch(() => {
      this.setFinalRevealedTeam(teamId)
      this.triggerSave()
    })
  }

  // MARK: - Scores

  adjustScore(teamId: string, amount: number, reason: ScoreReason = 'hostEdit'): void {
    const team = this.findTeam(teamId)
    if (!team) return
    const name: ScoreUndoName = amount < 0 ? 'undo.deduct_points' : 'undo.award_points'
    this.setScore(teamId, team.score + amount, name, reason, 'change')
  }

  resetScore(teamId: string): void {
    this.setScore(teamId, 0, 'undo.reset_score', 'reset', 'change')
  }

  undoScore(): void {
    const step = this.scoreUndo.takeUndo()
    if (!step) return
    this.setScore(step.teamId, step.restoreTo, step.name, 'undo', 'undo')
    this.markDirty()
  }

  redoScore(): void {
    const step = this.scoreUndo.takeRedo()
    if (!step) return
    this.setScore(step.teamId, step.restoreTo, step.name, 'redo', 'redo')
    this.markDirty()
  }

  /** Forgets every score step, so an undo can't change a score from an earlier round or game. */
  clearScoreUndo(): void {
    this.scoreUndo.clear()
    this.markDirty()
  }

  // MARK: - Rounds and games

  advanceRound(): void {
    this.batch(() => {
      this.clearScoreUndo()
      const nextRound = this.gameValue.currentRound + 1
      const next = this.gameValue.rounds[nextRound]
      if (next) {
        if (next.round === 'finalOpenpardy') {
          this.showFinalOpenpardy()
        } else {
          this.setGame({ ...this.gameValue, currentRound: nextRound })
          this.setHighlightedTile(undefined)
          this.showBoard()
          this.boardIntroPendingValue = true
        }
      }
      this.triggerSave()
    })
  }

  loadGame(boards: readonly OpenpardyBoard[]): void {
    this.batch(() => {
      this.log.state(
        `GameState loaded a new game: ${boards.map((board) => `${describeRound(board.round)} '${board.title}'`).join(', ')}`,
      )
      this.clearScoreUndo()
      this.setGame({ rounds: boards, currentRound: 0, teams: defaultNewTeams(this.deps) })
      this.setPhase('setup')
      this.cancelResponse()
      this.setHighlightedTile(undefined)
      this.setCurrentQuestion(undefined)
      this.currentCategoryTitleValue = undefined
      this.setDailyDoubleTeam(undefined)
      this.setDailyDoubleWager(0)
      this.finalWagers = {}
      this.finalAnswers = {}
      this.setFinalRevealedTeam(undefined)
    })
  }

  /**
   * Ends a finished game: timers stop, nothing more is auto-saved, and the phase goes back to
   * setup. The app then returns to the launch screen and clears the save.
   */
  endGame(): void {
    this.batch(() => {
      this.log.state(`GameState ended the game. Final scores: ${scoreSummary(this.gameValue)}`)
      this.clearScoreUndo()
      this.cancelResponse()
      this.timer.stop()
      this.setPhase('setup')
      this.setCurrentQuestion(undefined)
      this.currentCategoryTitleValue = undefined
      this.setDailyDoubleTeam(undefined)
      this.setDailyDoubleWager(0)
      this.setFinalRevealedTeam(undefined)
      this.boardIntroPendingValue = false
    })
  }

  // MARK: - Teams

  addTeam(name = ''): void {
    const teams = this.gameValue.teams
    if (teams.length >= TEAM_MAX_COUNT) return
    this.batch(() => {
      const teamName = name === '' ? this.deps.t('team.default_name', [teams.length + 1]) : name
      const color = nextColor(teams)
      const team = makeTeam({ id: this.deps.newId(), name: teamName, color })
      this.setGame({ ...this.gameValue, teams: [...teams, team] })
      this.log.state(`Team added: ${this.teamLabel(team.id)} ${color}`, { team: teamName })
      this.triggerSave()
    })
  }

  removeTeamAt(index: number): void {
    const team = this.gameValue.teams[index]
    if (!team) return
    this.batch(() => {
      this.log.state(`Team removed: ${this.teamLabel(team.id)}`, { team: team.name })
      this.setGame({
        ...this.gameValue,
        teams: this.gameValue.teams.filter((_, position) => position !== index),
      })
      this.triggerSave()
    })
  }

  removeTeam(teamId: string): void {
    this.batch(() => {
      const team = this.findTeam(teamId)
      if (team) this.log.state(`Team removed: ${this.teamLabel(teamId)}`, { team: team.name })
      this.setGame({
        ...this.gameValue,
        teams: this.gameValue.teams.filter((candidate) => candidate.id !== teamId),
      })
      this.triggerSave()
    })
  }

  /**
   * Renames a team, cut to `TEAM_NAME_MAX_LENGTH` characters. The setup card commits on blur or
   * Return; Macpardy wrote the field straight into the team, so an empty name is allowed.
   */
  renameTeam(teamId: string, name: string): void {
    const team = this.findTeam(teamId)
    if (!team) return
    const next = clampTeamName(name)
    if (next === team.name) return
    this.batch(() => {
      this.log.change('Team.name', team.name, next, { team: next })
      this.setGame({
        ...this.gameValue,
        teams: this.gameValue.teams.map((candidate) =>
          candidate.id === teamId ? { ...candidate, name: next } : candidate,
        ),
      })
      this.triggerSave()
    })
  }

  /** Sets a team's color to one of `TEAM_COLOR_OPTIONS`; other names are ignored. */
  setTeamColor(teamId: string, color: string): void {
    const team = this.findTeam(teamId)
    if (!team || team.color === color || !TEAM_COLOR_OPTIONS.includes(color)) return
    this.batch(() => {
      this.log.change('Team.color', team.color, color, { team: team.name })
      this.setGame({
        ...this.gameValue,
        teams: this.gameValue.teams.map((candidate) =>
          candidate.id === teamId ? { ...candidate, color } : candidate,
        ),
      })
      this.triggerSave()
    })
  }

  // MARK: - Timers and buzz-in response

  /** Starts the question timer (Control's play button, ⌘T). */
  startTimer(): void {
    this.timer.start()
  }

  /** Pauses the question timer. */
  pauseTimer(): void {
    this.timer.stop()
  }

  /** Starts the question timer if it's stopped, pauses it if it's running (⌘T). */
  toggleTimer(): void {
    if (this.timer.isRunning) this.timer.stop()
    else this.timer.start()
  }

  /** Adds (or with a negative number, removes) seconds on the question timer (⌘+ / ⌘−). */
  addTimerSeconds(seconds: number): void {
    this.timer.addSeconds(seconds)
  }

  /**
   * Returns the question timer to the length set in Settings for the current phase: the Final
   * Openpardy timer in a Final phase, the question timer otherwise. Callers set the phase
   * first. Only a timer that starts afterwards is affected; one that is running is stopped by
   * the reset like any other.
   */
  resetTimer(): void {
    this.timer.reset(this.timerSecondsFor(this.phaseValue))
  }

  /** The one place the question timer's length is chosen. */
  private timerSecondsFor(phase: GamePhase): number {
    return isFinalPhase(phase)
      ? this.deps.settings.finalTimerSeconds()
      : this.deps.settings.questionTimerSeconds()
  }

  /**
   * Called when the phone buzzers report who is answering (undefined when no one is). A buzz
   * on a normal clue pauses the question timer and starts the team's response time. Daily
   * Doubles and Final Openpardy have no buzzing.
   */
  teamBuzzedIn(teamId: string | undefined): void {
    this.batch(() => {
      if (teamId === undefined) {
        // The buzzers stopped without the host judging this team (e.g. another team was marked
        // correct): drop the response.
        this.cancelResponse()
        return
      }
      if (
        teamId === this.answeringTeamIdValue ||
        this.phaseValue !== 'question' ||
        this.dailyDoubleTeamIdValue !== undefined
      ) {
        return
      }
      this.setAnsweringTeam(teamId)
      this.timer.stop()
      this.responseTimer.reset(this.responseSeconds)
      this.responseTimer.start()
    })
  }

  /**
   * The host marked a team correct or wrong on a normal clue. If that team was answering, its
   * response time ends. Wrong resumes the question timer from where it paused so other teams
   * can buzz; correct leaves it stopped. The host can judge before the response time runs out.
   */
  judgeResponse(teamId: string, isCorrect: boolean): void {
    if (this.answeringTeamIdValue !== teamId) return
    this.batch(() => {
      this.cancelResponse()
      if (!isCorrect && this.phaseValue === 'question' && this.timer.remainingSeconds > 0) {
        this.timer.start()
      }
    })
  }

  /** Stops and clears any response in progress without touching the question timer. */
  cancelResponse(): void {
    this.batch(() => {
      this.setAnsweringTeam(undefined)
      this.responseTimer.reset(this.responseSeconds)
    })
  }

  // MARK: - Private: changes with their log lines

  private setGame(next: Game): void {
    const previous = this.gameValue
    this.gameValue = next
    this.dirty = true
    if (previous.currentRound !== next.currentRound) {
      this.log.change(
        'GameState.round',
        logLabel(roundLabel(previous, previous.currentRound)),
        logLabel(roundLabel(next, next.currentRound)),
      )
    }
  }

  private setPhase(next: GamePhase): void {
    const previous = this.phaseValue
    this.phaseValue = next
    this.dirty = true
    this.log.change('GameState.phase', phaseLabel(previous), phaseLabel(next))
  }

  private setCurrentQuestion(next: Question | undefined): void {
    const previous = this.currentQuestionValue
    this.currentQuestionValue = next
    this.dirty = true
    if (previous?.id === next?.id) return
    this.log.change(
      'GameState.currentClue',
      logLabel(this.clueLabel(previous)),
      logLabel(this.clueLabel(next)),
    )
  }

  private setHighlightedTile(next: BoardPosition | undefined): void {
    const previous = this.highlightedTileValue
    this.highlightedTileValue = next
    this.dirty = true
    if (samePosition(previous, next)) return
    this.log.change('GameState.highlightedTile', positionLabel(previous), positionLabel(next))
  }

  private setAnsweringTeam(next: string | undefined): void {
    const previous = this.answeringTeamIdValue
    this.answeringTeamIdValue = next
    this.dirty = true
    this.log.change(
      'GameState.answeringTeam',
      logLabel(this.teamLabel(previous)),
      logLabel(this.teamLabel(next)),
    )
  }

  private setDailyDoubleTeam(next: string | undefined): void {
    const previous = this.dailyDoubleTeamIdValue
    this.dailyDoubleTeamIdValue = next
    this.dirty = true
    this.log.change(
      'GameState.dailyDoubleTeam',
      logLabel(this.teamLabel(previous)),
      logLabel(this.teamLabel(next)),
    )
  }

  private setDailyDoubleWager(next: number): void {
    const previous = this.dailyDoubleWagerValue
    this.dailyDoubleWagerValue = next
    this.dirty = true
    this.log.change('GameState.dailyDoubleWager', previous, next)
  }

  private setFinalRevealedTeam(next: string | undefined): void {
    const previous = this.finalRevealedTeamIdValue
    this.finalRevealedTeamIdValue = next
    this.dirty = true
    this.log.change(
      'GameState.finalRevealedTeam',
      logLabel(this.teamLabel(previous)),
      logLabel(this.teamLabel(next)),
    )
  }

  /** Sets a team's score and records the step that puts it back. */
  private setScore(
    teamId: string,
    newScore: number,
    name: ScoreUndoName,
    reason: ScoreReason,
    source: ScoreStepSource,
  ): void {
    const index = this.gameValue.teams.findIndex((team) => team.id === teamId)
    const team = this.gameValue.teams[index]
    if (!team) return
    this.batch(() => {
      const previous = team.score
      const delta = newScore - previous
      this.log.change(`${this.teamLabel(teamId)} score`, previous, newScore, {
        reason: `${delta >= 0 ? '+' : ''}${delta}, ${SCORE_REASON_TEXT[reason]}`,
        team: team.name,
      })
      const teams = this.gameValue.teams.map((candidate, position) =>
        position === index ? { ...candidate, score: newScore } : candidate,
      )
      this.setGame({ ...this.gameValue, teams })
      this.triggerSave()
      if (previous !== newScore) {
        this.scoreUndo.record({ teamId, restoreTo: previous, name }, source)
      }
    })
  }

  private markQuestionPlayed(questionId: string): void {
    const roundIndex = this.gameValue.currentRound
    const board = this.gameValue.rounds[roundIndex]
    if (!board) return
    const rounds = this.gameValue.rounds.map((candidate, index) =>
      index !== roundIndex
        ? candidate
        : {
            ...candidate,
            categories: candidate.categories.map((category) =>
              category.questions.some((question) => question.id === questionId)
                ? {
                    ...category,
                    questions: category.questions.map((question) =>
                      question.id === questionId ? { ...question, hasBeenPlayed: true } : question,
                    ),
                  }
                : category,
            ),
          },
    )
    this.setGame({ ...this.gameValue, rounds })
  }

  private triggerSave(): void {
    if (this.phaseValue === 'setup') return
    const snapshot = this.makeSnapshot()
    for (const listener of this.saveListeners) listener(snapshot)
  }

  // MARK: - Private: helpers

  private findTeam(teamId: string): Team | undefined {
    return this.gameValue.teams.find((team) => team.id === teamId)
  }

  private teamName(teamId: string): string | undefined {
    return this.findTeam(teamId)?.name
  }

  private teamLabel(teamId: string | undefined): string {
    return teamLabel(this.gameValue, teamId)
  }

  private clueLabel(question: Question | undefined): string {
    return clueLabel(this.gameValue, question, this.currentCategoryTitleValue)
  }

  private findInCurrentBoard(questionId: string | undefined): Question | undefined {
    if (questionId === undefined) return undefined
    for (const category of currentBoard(this.gameValue)?.categories ?? []) {
      const match = category.questions.find((question) => question.id === questionId)
      if (match) return match
    }
    return undefined
  }

  private markDirty(): void {
    this.batch(() => {
      this.dirty = true
    })
  }

  /** Runs `body` and tells subscribers once afterwards if anything changed. */
  private batch(body: () => void): void {
    this.batchDepth++
    try {
      body()
    } finally {
      this.batchDepth--
      if (this.batchDepth === 0 && this.dirty) {
        this.dirty = false
        for (const listener of this.changeListeners) listener()
      }
    }
  }
}
