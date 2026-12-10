// Ports of Macpardy's GameState tests, one `describe` per XCTest class: TeamTests (addTeam),
// GameStateUndoTests, GameStateEndGameTests, FinalWagerDefaultsTests, FinalAnswerGameStateTests,
// BoardHighlightTests, BoardIntroTests, ResponseTimerTests and GameStateLoggingTests. The run
// loop is replaced by the TestScheduler.
import { describe, expect, it } from 'vitest'
import { captureLogs } from '../logging/captureLogs'
import type { OpenpardyBoard } from '../model/board'
import { sampleBoard } from '../model/fixtures'
import { ALL_PHASES, isFinalPhase } from '../model/phase'
import type { GameSnapshot } from '../model/snapshot'
import { TEAM_DEFAULT_COLORS, TEAM_MAX_COUNT } from '../model/team'
import { gameSettings, SettingsKey } from '../settings/appSettings'
import { GameStore } from './gameStore'
import { makeStore, makeTestDeps, team } from './testing'

const twoSampleRounds = (newId: () => string) => [sampleBoard(newId), sampleBoard(newId)]

describe('TeamTests (GameStore)', () => {
  it('add team stops at max count', () => {
    const { store } = makeStore({ teams: [team('One')] })
    for (let i = 0; i < 10; i++) store.addTeam()
    expect(store.game.teams).toHaveLength(TEAM_MAX_COUNT)
  })

  it('added teams get distinct colors', () => {
    const { store } = makeStore({ teams: [] })
    for (let i = 0; i < TEAM_MAX_COUNT; i++) store.addTeam()
    const colors = store.game.teams.map((t) => t.color)
    expect(new Set(colors).size).toBe(TEAM_MAX_COUNT)
    expect(colors).toEqual(TEAM_DEFAULT_COLORS)
  })

  it('add team reuses a freed color', () => {
    const { store } = makeStore({ teams: [] })
    for (let i = 0; i < 3; i++) store.addTeam() // blue, red, green
    store.removeTeamAt(1) // frees red
    store.addTeam()
    expect(store.game.teams.at(-1)?.color).toBe('red')
  })

  it('new teams are named by their number unless given a name', () => {
    const { store } = makeStore({ teams: [team('One')] })
    store.addTeam()
    store.addTeam('Cats')
    expect(store.game.teams.map((t) => t.name)).toEqual(['One', 'Team 2', 'Cats'])
  })

  it('removes a team by id', () => {
    const blue = team('Blue')
    const { store } = makeStore({ teams: [team('Red'), blue] })
    store.removeTeam(blue.id)
    expect(store.game.teams.map((t) => t.name)).toEqual(['Red'])
  })
})

describe('GameStateUndoTests', () => {
  const setUp = (phase?: 'board') => {
    const { store } = makeStore(phase ? { phase } : {})
    const teamId = store.game.teams[0]?.id ?? ''
    return { store, teamId, score: () => store.game.teams[0]?.score }
  }

  it('award undo redo', () => {
    const { store, teamId, score } = setUp()
    store.adjustScore(teamId, 400)
    expect(score()).toBe(400)
    expect(store.undoScoreName).toBe('Award Points')

    store.undoScore()
    expect(score()).toBe(0)
    expect(store.redoScoreName).toBe('Award Points')

    store.redoScore()
    expect(score()).toBe(400)
  })

  it('deduct is named Deduct Points', () => {
    const { store, teamId, score } = setUp()
    store.adjustScore(teamId, -200)
    expect(store.undoScoreName).toBe('Deduct Points')
    store.undoScore()
    expect(score()).toBe(0)
  })

  it('reset score is undoable', () => {
    const { store, teamId, score } = setUp()
    store.adjustScore(teamId, 600)
    store.resetScore(teamId)
    expect(score()).toBe(0)
    expect(store.undoScoreName).toBe('Reset Score')

    store.undoScore()
    expect(score()).toBe(600)
  })

  it('undo and redo save the game', () => {
    const { store, teamId } = setUp('board') // nothing is saved during setup
    store.adjustScore(teamId, 100)
    const savedScores: (number | undefined)[] = []
    store.onSave((snapshot) => savedScores.push(snapshot.game.teams[0]?.score))

    store.undoScore()
    store.redoScore()
    expect(savedScores).toEqual([0, 100])
  })

  it('no change registers nothing', () => {
    const { store, teamId } = setUp()
    store.adjustScore(teamId, 0)
    expect(store.canUndoScore).toBe(false)
  })

  it('advancing a round clears the stack', () => {
    const { store, teamId } = setUp()
    store.adjustScore(teamId, 100)
    store.advanceRound()
    expect(store.canUndoScore).toBe(false)
  })

  it('loading a game clears the stack', () => {
    const { store, teamId } = setUp()
    store.adjustScore(teamId, 100)
    store.loadGame([sampleBoard(makeTestDeps().newId)])
    expect(store.canUndoScore).toBe(false)
  })

  it('restoring a game clears the stack', () => {
    const { store, teamId } = setUp()
    store.adjustScore(teamId, 100)
    store.restore(store.makeSnapshot())
    expect(store.canUndoScore).toBe(false)
  })

  it('a new change after an undo drops the redo', () => {
    const { store, teamId } = setUp()
    store.adjustScore(teamId, 100)
    store.undoScore()
    store.adjustScore(teamId, 200)
    expect(store.canRedoScore).toBe(false)
  })

  it('undo of a removed team changes nothing', () => {
    const { store, teamId } = setUp()
    store.adjustScore(teamId, 100)
    store.removeTeam(teamId)
    store.undoScore()
    expect(store.canUndoScore).toBe(false)
    expect(store.canRedoScore).toBe(false)
  })
})

describe('GameStateEndGameTests', () => {
  const makeFinishedGame = () => {
    const { store, deps } = makeStore({ teams: [team('Red', 800)] })
    store.startGame()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.revealAnswer()
    return { store, deps }
  }

  it('end game returns to setup and clears the clue', () => {
    const { store } = makeFinishedGame()
    store.revealFinalAnswer(store.game.teams[0]?.id)

    store.endGame()

    expect(store.phase).toBe('setup')
    expect(store.currentQuestion).toBeUndefined()
    expect(store.currentCategoryTitle).toBeUndefined()
    expect(store.finalOpenpardyRevealedTeamId).toBeUndefined()
    expect(store.boardIntroPending).toBe(false)
    expect(store.finalAnswerWindow).toBe('closed')
  })

  it('end game stops the timers', () => {
    const { store } = makeFinishedGame()
    store.timer.start()

    store.endGame()

    expect(store.timer.isRunning).toBe(false)
    expect(store.responseCountdown).toBeUndefined()
  })

  it('nothing is saved after the game ends', () => {
    const { store } = makeFinishedGame()
    let saves = 0
    store.onSave(() => saves++)

    store.endGame()
    store.adjustScore(store.game.teams[0]?.id ?? '', 100)

    expect(saves).toBe(0)
  })

  it('end game clears score undo', () => {
    const { store } = makeFinishedGame()
    store.adjustScore(store.game.teams[0]?.id ?? '', 100)

    store.endGame()

    expect(store.canUndoScore).toBe(false)
  })
})

describe('FinalWagerDefaultsTests', () => {
  const makeState = () => {
    const rich = team('Rich', 1200)
    const mid = team('Mid', 400)
    const broke = team('Broke', -200)
    const { store } = makeStore({ teams: [rich, mid, broke] })
    return { store, rich, mid, broke }
  }

  it('missing wagers go all in', () => {
    const { store, rich, mid, broke } = makeState()
    store.showFinalOpenpardy()
    expect(store.finalOpenpardyWagers).toEqual({})
    store.revealFinalOpenpardyQuestion()
    expect(store.finalOpenpardyWagers[rich.id]).toBe(1200)
    expect(store.finalOpenpardyWagers[mid.id]).toBe(400)
    expect(store.finalOpenpardyWagers[broke.id]).toBe(0)
    expect(store.phase).toBe('finalOpenpardyQuestion')
  })

  it('existing wagers are kept', () => {
    const { store, rich, mid } = makeState()
    store.showFinalOpenpardy()
    store.setFinalWager(rich.id, 0)
    store.revealFinalOpenpardyQuestion()
    expect(store.finalOpenpardyWagers[rich.id]).toBe(0)
    expect(store.finalOpenpardyWagers[mid.id]).toBe(400)
  })

  it('set wager clamps and rejects excluded', () => {
    const { store, rich, broke } = makeState()
    expect(store.setFinalWager(rich.id, 5_000)).toBe(1200)
    expect(store.setFinalWager(rich.id, -5)).toBe(0)
    expect(store.setFinalWager(broke.id, 10)).toBeUndefined()
    expect(store.finalOpenpardyWagers[broke.id]).toBeUndefined()
  })

  it('wager limits use scores', () => {
    const { store, rich, broke } = makeState()
    expect(store.finalWagerLimits[rich.id]).toBe(1200)
    expect(store.finalWagerLimits[broke.id]).toBe(0)
  })

  it('a cleared wager goes back to unset', () => {
    const { store, rich } = makeState()
    store.setFinalWager(rich.id, 100)
    store.clearFinalWager(rich.id)
    expect(store.finalOpenpardyWagers[rich.id]).toBeUndefined()
  })
})

describe('FinalAnswerGameStateTests', () => {
  const makeState = () => {
    const rich = team('Rich', 1200)
    const broke = team('Broke', -200)
    const made = makeStore({ teams: [rich, broke] })
    return { ...made, rich, broke }
  }

  it('answer window follows phase', () => {
    const { store } = makeState()
    store.startGame()
    expect(store.finalAnswerWindow).toBe('closed')
    store.showFinalOpenpardy()
    expect(store.finalAnswerWindow).toBe('closed')
    store.revealFinalOpenpardyQuestion()
    expect(store.finalAnswerWindow).toBe('open')
    store.revealAnswer()
    expect(store.finalAnswerWindow).toBe('locked')
  })

  it('answers stored only while clue is up', () => {
    const { store, rich, broke } = makeState()
    store.showFinalOpenpardy()
    store.setFinalAnswer(rich.id, 'Too early')
    expect(store.finalOpenpardyAnswers[rich.id]).toBeUndefined()

    store.revealFinalOpenpardyQuestion()
    store.setFinalAnswer(rich.id, '  What is Paris? ')
    // Excluded teams can still answer for fun.
    store.setFinalAnswer(broke.id, 'What is Rome?')
    expect(store.finalOpenpardyAnswers[rich.id]).toBe('What is Paris?')
    expect(store.finalOpenpardyAnswers[broke.id]).toBe('What is Rome?')

    store.revealAnswer()
    store.setFinalAnswer(rich.id, 'What is Lyon?')
    expect(store.finalOpenpardyAnswers[rich.id]).toBe('What is Paris?')
  })

  it('answers lock when timer runs out', () => {
    const { store, rich } = makeState()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.setFinalAnswer(rich.id, 'What is Paris?')

    store.timer.addSeconds(-10_000)
    expect(store.timer.isExpired).toBe(true)
    expect(store.finalAnswerWindow).toBe('locked')
    store.setFinalAnswer(rich.id, 'What is Lyon?')
    expect(store.finalOpenpardyAnswers[rich.id], 'late answer ignored').toBe('What is Paris?')

    // The host gives more time: answers reopen.
    store.timer.addSeconds(5)
    expect(store.timer.isExpired).toBe(false)
    expect(store.finalAnswerWindow).toBe('open')
    store.setFinalAnswer(rich.id, 'What is Lyon?')
    expect(store.finalOpenpardyAnswers[rich.id]).toBe('What is Lyon?')

    // Running out again, then resetting the timer, reopens too.
    store.timer.addSeconds(-10_000)
    expect(store.finalAnswerWindow).toBe('locked')
    store.resetTimer()
    expect(store.finalAnswerWindow).toBe('open')
  })

  it('answers lock when a running timer expires on its own', () => {
    const { store, deps } = makeState()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.timer.start()
    let changes = 0
    store.subscribe(() => changes++)
    // The Final clue runs for the Final timer length (30 s by default).
    deps.scheduler.advance(30_000)
    expect(store.finalAnswerWindow).toBe('locked')
    expect(changes).toBeGreaterThan(0)
  })

  it('reveal after time up stays locked', () => {
    const { store } = makeState()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.timer.addSeconds(-10_000)
    store.revealAnswer()
    expect(store.finalAnswerWindow).toBe('locked')
  })

  it('unknown team and blank answer are ignored', () => {
    const { store, rich } = makeState()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.setFinalAnswer('ghost', 'Ghost')
    store.setFinalAnswer(rich.id, '   ')
    expect(store.finalOpenpardyAnswers).toEqual({})
  })

  it('answers are folded onto one line and capped at 200 characters', () => {
    const { store, rich } = makeState()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.setFinalAnswer(rich.id, 'What is\nParis?')
    expect(store.finalOpenpardyAnswers[rich.id]).toBe('What is Paris?')
    store.setFinalAnswer(rich.id, 'x'.repeat(250))
    expect(store.finalOpenpardyAnswers[rich.id]).toHaveLength(200)
  })

  it('reveal one team at a time after response', () => {
    const { store, rich, broke } = makeState()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.revealFinalAnswer(rich.id)
    expect(store.finalOpenpardyRevealedTeamId, "can't reveal before the response").toBeUndefined()

    store.revealAnswer()
    store.revealFinalAnswer(rich.id)
    expect(store.finalOpenpardyRevealedTeam?.id).toBe(rich.id)
    store.revealFinalAnswer(broke.id)
    expect(store.finalOpenpardyRevealedTeam?.id).toBe(broke.id)
    store.revealFinalAnswer(undefined)
    expect(store.finalOpenpardyRevealedTeam).toBeUndefined()
    store.revealFinalAnswer('ghost')
    expect(store.finalOpenpardyRevealedTeamId).toBeUndefined()
  })

  it('new final and board clear answers and spotlight', () => {
    const { store, rich } = makeState()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.setFinalAnswer(rich.id, 'Paris')
    store.revealAnswer()
    store.revealFinalAnswer(rich.id)

    store.showBoard()
    expect(store.finalOpenpardyRevealedTeamId).toBeUndefined()

    store.showFinalOpenpardy()
    expect(store.finalOpenpardyAnswers).toEqual({})
  })

  it('answers survive auto-save', () => {
    const { store, deps, rich } = makeState()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.setFinalAnswer(rich.id, 'Paris')
    store.revealAnswer()
    store.revealFinalAnswer(rich.id)

    // The JSON codec (Macpardy keys, Swift phase values) is issue #3; plain JSON here.
    const decoded = JSON.parse(JSON.stringify(store.makeSnapshot())) as GameSnapshot
    const restored = GameStore.fromSnapshot(deps, decoded)
    expect(restored.finalOpenpardyAnswers[rich.id]).toBe('Paris')
    expect(restored.finalOpenpardyRevealedTeamId).toBe(rich.id)

    const other = makeStore().store
    other.restore(decoded)
    expect(other.finalOpenpardyAnswers[rich.id]).toBe('Paris')
  })

  it('save from before answers still loads', () => {
    const { store, deps } = makeState()
    store.startGame()
    const snapshot = store.makeSnapshot()
    expect(snapshot.finalOpenpardyAnswers, 'empty answers are left out').toBeUndefined()
    const old: GameSnapshot = Object.fromEntries(
      Object.entries(snapshot).filter(
        ([key]) => key !== 'finalOpenpardyAnswers' && key !== 'finalOpenpardyRevealedTeamId',
      ),
    ) as unknown as GameSnapshot
    expect(GameStore.fromSnapshot(deps, old).finalOpenpardyAnswers).toEqual({})
  })
})

describe('BoardHighlightTests', () => {
  const boardState = (rounds?: (newId: () => string) => readonly OpenpardyBoard[]) => {
    const { store } = makeStore(rounds ? { rounds } : {})
    store.startGame()
    return store
  }

  it('arrows only work on the board', () => {
    const { store } = makeStore()
    store.moveHighlight('down')
    expect(store.highlightedTile, 'setup ignores the arrows').toBeUndefined()

    store.startGame()
    store.moveHighlight('down')
    expect(store.highlightedTile).toEqual({ column: 0, row: 0 })
  })

  it('return opens the highlighted clue', () => {
    const store = boardState()
    store.moveHighlight('right')
    store.moveHighlight('right')
    store.moveHighlight('down')
    const position = store.highlightedTile
    if (!position) throw new Error('a tile is highlighted')
    const category = store.game.rounds[0]?.categories[position.column]
    const expected = category?.questions[position.row]

    store.openHighlightedQuestion()

    expect(store.currentQuestion?.id).toBe(expected?.id)
    expect(store.currentCategoryTitle).toBe(category?.title)
    expect(['question', 'dailyDouble']).toContain(store.phase)
    expect(
      store.game.rounds[0]?.categories[position.column]?.questions[position.row]?.hasBeenPlayed,
    ).toBe(true)
  })

  it('return with nothing highlighted does nothing', () => {
    const store = boardState()
    store.openHighlightedQuestion()
    expect(store.phase).toBe('board')
    expect(store.currentQuestion).toBeUndefined()
  })

  it("played tile can't be opened again and arrows move on", () => {
    const store = boardState()
    store.moveHighlight('down')
    store.openHighlightedQuestion()
    store.showBoard()

    expect(store.highlightedTile, 'kept so the next press starts here').toEqual({
      column: 0,
      row: 0,
    })
    store.openHighlightedQuestion()
    expect(store.phase, "a played tile doesn't reopen").toBe('board')

    store.moveHighlight('down')
    expect(store.highlightedTile).toEqual({ column: 0, row: 1 })
  })

  it('new round clears the highlight', () => {
    const store = boardState(twoSampleRounds)
    store.moveHighlight('down')
    store.advanceRound()
    expect(store.highlightedTile).toBeUndefined()
  })

  it('loading a game clears the highlight', () => {
    const store = boardState()
    store.moveHighlight('down')
    store.loadGame([sampleBoard(makeTestDeps().newId)])
    expect(store.highlightedTile).toBeUndefined()
  })
})

describe('BoardIntroTests', () => {
  it('intro starts with the game and ends with the first clue', () => {
    const { store } = makeStore()
    expect(store.boardIntroPending).toBe(false)

    store.startGame()
    expect(store.boardIntroPending).toBe(true)

    const category = store.game.rounds[0]?.categories[0]
    const question = category?.questions.find((q) => !q.isDailyDouble)
    store.selectQuestion(question?.id ?? '', category?.title ?? '')
    expect(store.boardIntroPending).toBe(false)

    store.showBoard()
    expect(store.boardIntroPending, "returning from a clue doesn't replay the intro").toBe(false)
  })

  it('advancing round plays intro again', () => {
    const { store } = makeStore({ rounds: twoSampleRounds })
    store.startGame()

    store.advanceRound()
    expect(store.game.currentRound).toBe(1)
    expect(store.boardIntroPending).toBe(true)
  })
})

describe('Daily Double and rounds', () => {
  it('a Daily Double asks for a wager of at least 1000 from the first team', () => {
    const { store } = makeStore({
      rounds: (newId) => {
        const board = sampleBoard(newId)
        const [first, ...rest] = board.categories
        if (!first) return [board]
        return [
          {
            ...board,
            categories: [
              {
                ...first,
                questions: first.questions.map((q, i) =>
                  i === 0 ? { ...q, isDailyDouble: true } : q,
                ),
              },
              ...rest,
            ],
          },
        ]
      },
    })
    store.startGame()
    const category = store.game.rounds[0]?.categories[0]
    store.selectQuestion(category?.questions[0]?.id ?? '', category?.title ?? '')
    expect(store.phase).toBe('dailyDouble')
    expect(store.dailyDoubleTeamId).toBe(store.game.teams[0]?.id)
    expect(store.dailyDoubleWager).toBe(1000)

    const second = store.game.teams[1]?.id ?? ''
    store.submitDailyDoubleWager(second, 600)
    expect(store.phase).toBe('question')
    expect(store.dailyDoubleTeamId).toBe(second)
    expect(store.dailyDoubleWager).toBe(600)
  })

  it('an unknown clue id is ignored', () => {
    const { store } = makeStore()
    store.startGame()
    store.selectQuestion('nope', 'Nope')
    expect(store.phase).toBe('board')
  })

  it('next round goes to Final when it is the last round', () => {
    const { store } = makeStore({
      rounds: (newId) => [
        sampleBoard(newId),
        {
          id: newId(),
          title: 'Final',
          round: 'finalOpenpardy',
          categories: [
            {
              id: newId(),
              title: 'Art',
              questions: [
                {
                  id: newId(),
                  value: 0,
                  clue: 'c',
                  response: 'r',
                  hasBeenPlayed: false,
                  isDailyDouble: false,
                },
              ],
            },
          ],
        },
      ],
    })
    store.startGame()
    store.advanceRound()
    expect(store.phase).toBe('finalOpenpardyCategory')
    expect(store.currentCategoryTitle).toBe('Art')
    expect(store.game.currentRound).toBe(0)
  })

  it('Final without a Final board uses placeholder text', () => {
    const { store } = makeStore()
    store.showFinalOpenpardy()
    expect(store.currentCategoryTitle).toBe('Final Openpardy')
    expect(store.currentQuestion?.clue).toBe('Final Openpardy Clue')
    store.showFinalOpenpardy('History')
    expect(store.currentCategoryTitle).toBe('History')
  })

  it('subscribers hear once per intent', () => {
    const { store } = makeStore()
    let changes = 0
    store.subscribe(() => changes++)
    store.startGame()
    expect(changes).toBe(1)
    store.advanceRound() // nothing to advance to, still saves and clears undo
    store.moveHighlight('down')
    expect(changes).toBe(3)
  })

  it('restores a snapshot into a fresh store', () => {
    const { store, deps } = makeStore({ teams: [team('Red', 600), team('Blue', -100)] })
    store.startGame()
    const category = store.game.rounds[0]?.categories[1]
    store.selectQuestion(category?.questions[2]?.id ?? '', category?.title ?? '')

    const restored = GameStore.fromSnapshot(deps, store.makeSnapshot())
    expect(restored.game.teams.map((t) => [t.name, t.score])).toEqual([
      ['Red', 600],
      ['Blue', -100],
    ])
    expect(restored.phase).toBe('question')
    expect(restored.currentQuestion?.id).toBe(category?.questions[2]?.id)
    expect(restored.currentCategoryTitle).toBe(category?.title)
  })
})

describe('ResponseTimerTests', () => {
  const makeStateOnClue = () => {
    const red = team('Red')
    const blue = team('Blue')
    const made = makeStore({ teams: [red, blue], phase: 'board' })
    const category = made.store.game.rounds[0]?.categories.find((c) =>
      c.questions.some((q) => !q.isDailyDouble),
    )
    const question = category?.questions.find((q) => !q.isDailyDouble)
    made.store.selectQuestion(question?.id ?? '', category?.title ?? '')
    made.store.timer.start()
    return { ...made, red, blue }
  }

  it('buzz pauses question timer and starts response', () => {
    const { store, red } = makeStateOnClue()

    store.teamBuzzedIn(red.id)

    expect(store.timer.isRunning).toBe(false)
    expect(store.responseTimer.isRunning).toBe(true)
    expect(store.responseTimer.remainingSeconds).toBe(store.responseSeconds)
    expect(store.answeringTeamId).toBe(red.id)
    expect(store.responseCountdown?.teamId).toBe(red.id)
    expect(store.responseCountdown?.secondsLeft).toBe(5)
    expect(store.responseCountdown?.totalSeconds).toBe(5)
  })

  it('repeated report of same team does not restart response', () => {
    const { store, red } = makeStateOnClue()
    store.teamBuzzedIn(red.id)
    store.responseTimer.addSeconds(-2)

    store.teamBuzzedIn(red.id)

    expect(store.responseTimer.remainingSeconds).toBeCloseTo(store.responseSeconds - 2, 3)
  })

  it('buzz is ignored on Daily Double', () => {
    const { store, red, blue } = makeStateOnClue()
    store.submitDailyDoubleWager(red.id, 500)

    store.teamBuzzedIn(blue.id)

    expect(store.answeringTeamId).toBeUndefined()
    expect(store.responseTimer.isRunning).toBe(false)
  })

  it('buzz is ignored outside the question phase', () => {
    const { store, red } = makeStateOnClue()
    store.revealAnswer()

    store.teamBuzzedIn(red.id)

    expect(store.answeringTeamId).toBeUndefined()
    expect(store.responseTimer.isRunning).toBe(false)
  })

  it('wrong resumes question timer where it paused', () => {
    const { store, red } = makeStateOnClue()
    store.timer.addSeconds(-3)
    const remainingAtBuzz = store.timer.remainingSeconds
    store.teamBuzzedIn(red.id)

    // Judged before the response time runs out.
    store.judgeResponse(red.id, false)

    expect(store.timer.isRunning).toBe(true)
    expect(store.timer.remainingSeconds).toBeCloseTo(remainingAtBuzz, 3)
    expect(store.answeringTeamId).toBeUndefined()
    expect(store.responseCountdown).toBeUndefined()
    expect(store.responseTimer.isRunning).toBe(false)
  })

  it('correct leaves question timer stopped', () => {
    const { store, red } = makeStateOnClue()
    store.teamBuzzedIn(red.id)

    store.judgeResponse(red.id, true)

    expect(store.timer.isRunning).toBe(false)
    expect(store.answeringTeamId).toBeUndefined()
    expect(store.responseTimer.isRunning).toBe(false)
  })

  it('wrong after question time ran out does not restart it', () => {
    const { store, red } = makeStateOnClue()
    store.teamBuzzedIn(red.id)
    store.timer.addSeconds(-60)

    store.judgeResponse(red.id, false)

    expect(store.timer.isRunning).toBe(false)
    expect(store.timer.remainingSeconds).toBe(0)
  })

  it('judging another team leaves response running', () => {
    const { store, red, blue } = makeStateOnClue()
    store.teamBuzzedIn(red.id)

    store.judgeResponse(blue.id, false)

    expect(store.answeringTeamId).toBe(red.id)
    expect(store.responseTimer.isRunning).toBe(true)
    expect(store.timer.isRunning).toBe(false)
  })

  it('next team gets a fresh response after wrong', () => {
    const { store, red, blue } = makeStateOnClue()
    store.teamBuzzedIn(red.id)
    store.responseTimer.addSeconds(-3)
    store.judgeResponse(red.id, false)

    store.teamBuzzedIn(blue.id)

    expect(store.answeringTeamId).toBe(blue.id)
    expect(store.responseTimer.remainingSeconds).toBe(store.responseSeconds)
    expect(store.timer.isRunning).toBe(false)
  })

  it('buzzers stopping without judgement cancels without resuming', () => {
    const { store, red } = makeStateOnClue()
    store.teamBuzzedIn(red.id)

    store.teamBuzzedIn(undefined)

    expect(store.answeringTeamId).toBeUndefined()
    expect(store.responseTimer.isRunning).toBe(false)
    expect(store.timer.isRunning).toBe(false)
  })

  it('reveal answer and return to board cancel response', () => {
    const { store, red } = makeStateOnClue()
    store.teamBuzzedIn(red.id)
    store.revealAnswer()
    expect(store.answeringTeamId).toBeUndefined()
    expect(store.responseTimer.isRunning).toBe(false)

    const other = makeStateOnClue()
    other.store.teamBuzzedIn(other.blue.id)
    other.store.showBoard()
    expect(other.store.answeringTeamId).toBeUndefined()
    expect(other.store.responseTimer.isRunning).toBe(false)
  })

  it('the response countdown runs down with the clock', () => {
    const { store, deps, red } = makeStateOnClue()
    store.teamBuzzedIn(red.id)
    deps.scheduler.advance(1_500)
    expect(store.responseCountdown?.secondsLeft).toBe(4)
    deps.scheduler.advance(3_500)
    expect(store.responseCountdown?.secondsLeft).toBe(0)
    expect(store.responseTimer.isExpired).toBe(true)
    // Nothing is auto-scored.
    expect(store.game.teams.map((t) => t.score)).toEqual([0, 0])
  })
})

describe('GameStateLoggingTests', () => {
  const clue = 'Longest river in Africa'
  const response = 'What is the Nile?'

  const makeState = () =>
    makeStore({
      rounds: (newId) => [
        {
          id: newId(),
          title: 'Round One',
          round: 'openpardy',
          categories: [
            {
              id: newId(),
              title: 'Rivers',
              questions: [
                {
                  id: newId(),
                  value: 200,
                  clue,
                  response,
                  hasBeenPlayed: false,
                  isDailyDouble: false,
                },
                {
                  id: newId(),
                  value: 400,
                  clue: 'Second clue text',
                  response: 'Second answer text',
                  hasBeenPlayed: false,
                  isDailyDouble: false,
                },
              ],
            },
          ],
        },
      ],
      teams: [team('Red'), team('Blue', 400)],
    }).store

  it('phase changes are logged', () => {
    const state = makeState()
    const log = captureLogs(() => {
      state.startGame()
    })
    expect(log.messages).toContain('state: GameState.phase: setup → board')
  })

  it('picking a clue logs where it is but not its text', () => {
    const state = makeState()
    state.startGame()
    const question = state.game.rounds[0]?.categories[0]?.questions[1]

    const log = captureLogs(() => {
      state.selectQuestion(question?.id ?? '', 'Rivers')
      state.revealAnswer()
    })

    expect(log.messages.filter((m) => m.includes('currentClue'))).toEqual([
      "state: GameState.currentClue: none → R1 · 'Rivers' · $400 (C1 row 2)",
    ])
    expect(log.messages).toContain('state: GameState.phase: board → question')
    expect(log.messages).toContain('state: GameState.phase: question → answer')
    for (const message of log.messages) {
      expect(message).not.toContain('Second clue text')
      expect(message).not.toContain('Second answer text')
    }
  })

  it('score changes carry their reason', () => {
    const state = makeState()
    const blue = state.game.teams[1]?.id ?? ''

    const log = captureLogs(() => {
      state.adjustScore(blue, 400, 'correct')
      state.adjustScore(blue, -200, 'incorrect')
      state.adjustScore(blue, 100)
    })

    expect(log.messages.filter((m) => m.includes('score'))).toEqual([
      "state: Team 2 'Blue' score: 400 → 800 (+400, correct)",
      "state: Team 2 'Blue' score: 800 → 600 (-200, incorrect)",
      "state: Team 2 'Blue' score: 600 → 700 (+100, host edit)",
    ])
    expect(log.entries.find((e) => e.message.includes('score'))?.team).toBe('Blue')
  })

  it('resetting a zero score logs nothing', () => {
    const state = makeState()
    const log = captureLogs(() => {
      state.resetScore(state.game.teams[0]?.id ?? '')
    })
    expect(log.messages.some((m) => m.includes('score'))).toBe(false)
  })

  it('undoing a score is logged as undo', () => {
    const state = makeState()
    const red = state.game.teams[0]?.id ?? ''
    state.adjustScore(red, 200, 'correct')

    const log = captureLogs(() => {
      state.undoScore()
    })

    expect(log.messages).toContain("state: Team 1 'Red' score: 200 → 0 (-200, undo)")
  })

  it('final answers log their length only', () => {
    const state = makeState()
    state.startGame()
    state.showFinalOpenpardy()
    state.revealFinalOpenpardyQuestion()
    const blue = state.game.teams[1]?.id ?? ''

    const log = captureLogs(() => {
      state.setFinalAnswer(blue, 'What is the Nile?')
    })

    expect(log.messages).toEqual(["state: Team 2 'Blue' Final answer saved (length 17)"])
  })

  it('final wagers are logged with the defaults applied', () => {
    const state = makeState()
    state.startGame()
    state.showFinalOpenpardy()
    const blue = state.game.teams[1]?.id ?? ''

    const log = captureLogs(() => {
      state.setFinalWager(blue, 1_000)
      state.revealFinalOpenpardyQuestion()
    })

    expect(log.messages).toContain("state: Team 2 'Blue' Final wager: none → 400 (asked for 1000)")
    expect(log.messages).toContain("state: Team 1 'Red' Final wager: none → 0 (not eligible)")
  })

  it('no line ever has the clue or response', () => {
    const state = makeState()
    const log = captureLogs(() => {
      state.startGame()
      const question = state.game.rounds[0]?.categories[0]?.questions[0]
      state.selectQuestion(question?.id ?? '', 'Rivers')
      state.adjustScore(state.game.teams[0]?.id ?? '', 200, 'correct')
      state.revealAnswer()
      state.showBoard()
      state.endGame()
    })
    expect(log.messages.length).toBeGreaterThan(0)
    for (const message of log.messages) {
      expect(message).not.toContain(clue)
      expect(message).not.toContain(response)
    }
  })

  it('no line ever has a Final answer', () => {
    const state = makeState()
    const answer = 'What is the Amazon?'
    const log = captureLogs(() => {
      state.startGame()
      state.showFinalOpenpardy()
      state.revealFinalOpenpardyQuestion()
      state.setFinalAnswer(state.game.teams[1]?.id ?? '', answer)
      state.revealAnswer()
      state.revealFinalAnswer(state.game.teams[1]?.id)
      state.restore(state.makeSnapshot())
      state.endGame()
    })
    expect(log.messages.length).toBeGreaterThan(0)
    for (const message of log.messages) expect(message).not.toContain(answer)
  })
})

describe('Team setup and timer intents (Openpardy)', () => {
  it('renames a team, clamped to the max length', () => {
    const one = team('One')
    const { store } = makeStore({ teams: [one] })
    store.renameTeam(one.id, `  ${'x'.repeat(150)}  `)
    expect(store.game.teams[0]?.name).toBe('x'.repeat(100))
  })

  it('logs a rename and ignores unknown teams and unchanged names', () => {
    const one = team('One')
    const { store } = makeStore({ teams: [one] })
    const { messages } = captureLogs(() => {
      store.renameTeam(one.id, 'One')
      store.renameTeam('missing', 'Two')
      store.renameTeam(one.id, 'Cats')
    })
    expect(messages.filter((line) => line.includes('Team.name'))).toHaveLength(1)
    expect(store.game.teams[0]?.name).toBe('Cats')
  })

  it('sets a team color only to a known color', () => {
    const one = team('One')
    const { store } = makeStore({ teams: [one] })
    store.setTeamColor(one.id, 'purple')
    expect(store.game.teams[0]?.color).toBe('purple')
    store.setTeamColor(one.id, 'teal')
    expect(store.game.teams[0]?.color).toBe('purple')
  })

  it('starts, pauses, toggles and adjusts the question timer', () => {
    const { store } = makeStore({ phase: 'question' })
    store.startTimer()
    expect(store.timer.isRunning).toBe(true)
    store.pauseTimer()
    expect(store.timer.isRunning).toBe(false)
    store.toggleTimer()
    expect(store.timer.isRunning).toBe(true)
    store.toggleTimer()
    const before = store.timer.remainingSeconds
    store.addTimerSeconds(5)
    expect(store.timer.remainingSeconds).toBe(before + 5)
  })
})

describe('Board hover and intro (Openpardy)', () => {
  it('highlights an open tile on hover and ignores played or off-board tiles', () => {
    const { store } = makeStore({ phase: 'board' })
    store.highlightTile({ column: 1, row: 2 })
    expect(store.highlightedTile).toEqual({ column: 1, row: 2 })
    store.highlightTile({ column: 9, row: 0 })
    expect(store.highlightedTile).toEqual({ column: 1, row: 2 })
    const played = store.game.rounds[0]?.categories[0]?.questions[0]
    if (!played) throw new Error('sample board')
    store.selectQuestion(played.id, 'C')
    store.showBoard()
    store.highlightTile({ column: 0, row: 0 })
    expect(store.highlightedTile).not.toEqual({ column: 0, row: 0 })
  })

  it('clears the intro flag once the Display has played it', () => {
    const { store } = makeStore({ phase: 'setup' })
    store.startGame()
    expect(store.boardIntroPending).toBe(true)
    let changes = 0
    store.subscribe(() => changes++)
    store.finishBoardIntro()
    store.finishBoardIntro()
    expect(store.boardIntroPending).toBe(false)
    expect(changes).toBe(1)
  })
})

// Issue #24 (Macpardy #119): the Final Openpardy phases use their own timer length.
describe('FinalTimerTests', () => {
  const makeWithSettings = (values: Record<string, unknown> = {}) => {
    const stored = new Map(Object.entries(values))
    const settings = gameSettings((key) => stored.get(key))
    const made = makeStore({ teams: [team('Red', 800)] }, makeTestDeps({ settings }))
    return { ...made, stored }
  }

  const firstClue = (store: GameStore) => {
    const category = store.game.rounds[0]?.categories[0]
    return { id: category?.questions[0]?.id ?? '', title: category?.title ?? '' }
  }

  it('only the three Final phases are Final phases', () => {
    expect(ALL_PHASES.filter(isFinalPhase)).toEqual([
      'finalOpenpardyCategory',
      'finalOpenpardyQuestion',
      'finalOpenpardyAnswer',
    ])
  })

  it('a regular clue uses the question timer', () => {
    const { store } = makeWithSettings()
    store.startGame()
    const clue = firstClue(store)
    store.selectQuestion(clue.id, clue.title)
    expect(store.phase).toBe('question')
    expect(store.timer.remainingSeconds).toBe(15)
  })

  it('entering Final and revealing its clue use the Final length', () => {
    const { store } = makeWithSettings()
    store.startGame()
    store.showFinalOpenpardy()
    expect(store.timer.remainingSeconds).toBe(30)
    store.timer.addSeconds(-12)
    store.revealFinalOpenpardyQuestion()
    expect(store.timer.remainingSeconds).toBe(30)
  })

  it('a custom Final length is honoured', () => {
    const { store } = makeWithSettings({
      [SettingsKey.questionTimerSeconds]: 10,
      [SettingsKey.finalTimerSeconds]: 45,
    })
    store.startGame()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    expect(store.timer.remainingSeconds).toBe(45)
  })

  it('reset uses the Final length in Final and the question length elsewhere', () => {
    const { store } = makeWithSettings({ [SettingsKey.finalTimerSeconds]: 40 })
    store.startGame()
    const clue = firstClue(store)
    store.selectQuestion(clue.id, clue.title)
    store.timer.addSeconds(-5)
    store.resetTimer()
    expect(store.timer.remainingSeconds).toBe(15)

    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.timer.addSeconds(-5)
    store.resetTimer()
    expect(store.timer.remainingSeconds).toBe(40)

    store.revealAnswer()
    expect(store.phase).toBe('finalOpenpardyAnswer')
    store.resetTimer()
    expect(store.timer.remainingSeconds).toBe(40)
  })

  it('restoring a game in a Final phase sets the Final length', () => {
    const { store, deps } = makeWithSettings({ [SettingsKey.finalTimerSeconds]: 50 })
    store.startGame()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    const snapshot = store.makeSnapshot()

    const other = new GameStore(deps)
    expect(other.timer.remainingSeconds).toBe(15)
    other.restore(snapshot)
    expect(other.phase).toBe('finalOpenpardyQuestion')
    expect(other.timer.remainingSeconds).toBe(50)
    expect(GameStore.fromSnapshot(deps, snapshot).timer.remainingSeconds).toBe(50)
  })

  it('changing the setting leaves a running timer alone', () => {
    const { store, stored } = makeWithSettings()
    store.startGame()
    store.showFinalOpenpardy()
    store.revealFinalOpenpardyQuestion()
    store.timer.start()
    stored.set(SettingsKey.finalTimerSeconds, 60)
    expect(store.timer.isRunning).toBe(true)
    expect(store.timer.remainingSeconds).toBeCloseTo(30, 3)
    store.resetTimer()
    expect(store.timer.remainingSeconds).toBe(60)
  })
})
