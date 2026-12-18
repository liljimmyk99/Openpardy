import { describe, expect, it } from 'vitest'
import { captureLogs } from '../../core/logging/captureLogs'
import { makeTestDeps } from '../../core/game/testing'
import type { GameSnapshot } from '../../core/model/snapshot'
import type { AppView, SoundCommand } from '../../shared/ipc'
import { makeTestBoards } from '../testing/boards'
import { BuzzerState } from '../buzzer/BuzzerState'
import { FakeBuzzerBackend, type FakeBackendCall } from '../buzzer/testing/FakeBuzzerBackend'
import { AUTO_SAVE_DEBOUNCE_MS } from './AutoSaver'
import { buzzerModeFor, GameHost, savedGameSummary } from './GameHost'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

function setup(options: { saved?: GameSnapshot; seen?: boolean } = {}) {
  const deps = makeTestDeps()
  let stored = options.saved
  let seen = options.seen ?? true
  let displayShown = 0
  const sounds: SoundCommand[] = []
  const saves: GameSnapshot[] = []
  const host = new GameHost({
    ...deps,
    saveStore: {
      save: (snapshot) => {
        saves.push(snapshot)
        stored = snapshot
        return Promise.resolve()
      },
      load: () => Promise.resolve(stored),
      clear: () => {
        stored = undefined
        return Promise.resolve()
      },
    },
    sound: (command) => sounds.push(command),
    loadBuiltIn: (gameId) =>
      gameId === 'classic.json'
        ? Promise.resolve(makeTestBoards(PNG))
        : Promise.reject(new Error('missing')),
    showDisplay: () => displayShown++,
    walkthroughSeen: { seen: () => seen, markSeen: () => (seen = true) },
  })
  const views: AppView[] = []
  host.subscribe((view) => views.push(view))
  return {
    host,
    deps,
    sounds,
    saves,
    views,
    last: () => views.at(-1) as AppView,
    stored: () => stored,
    seen: () => seen,
    displayShown: () => displayShown,
  }
}

/** A game started from a built-in and moved past setup to the board. */
async function startedGame() {
  const context = setup()
  await context.host.dispatch({ type: 'playBuiltIn', gameId: 'classic.json' })
  await context.host.dispatch({ type: 'startGame' })
  return context
}

describe('GameHost', () => {
  it('sends the view on subscribe and after each change', async () => {
    const { host, views, last } = setup()
    expect(views).toHaveLength(1)
    expect(last().hasSelectedGame).toBe(false)
    await host.dispatch({ type: 'addTeam' })
    expect(views.length).toBeGreaterThan(1)
    expect(last().game.game.teams).toHaveLength(4)
  })

  it('plays a built-in game: selected, in setup, with availability for setup', async () => {
    const { host, last } = setup()
    await host.dispatch({ type: 'playBuiltIn', gameId: 'classic.json' })
    expect(last().hasSelectedGame).toBe(true)
    expect(last().game.phase).toBe('setup')
    expect(last().availability.canShowDisplay).toBe(true)
    expect(last().availability.canAdvanceRound).toBe(false)
    await host.dispatch({ type: 'startGame' })
    expect(last().game.phase).toBe('board')
    expect(last().availability.canAdvanceRound).toBe(true)
  })

  it('rejects a built-in game that does not load, leaving nothing selected', async () => {
    const { host, last } = setup()
    await expect(host.dispatch({ type: 'playBuiltIn', gameId: 'nope.json' })).rejects.toThrow()
    expect(last().hasSelectedGame).toBe(false)
  })

  it('sends questions without picture bytes and serves the bytes by id', async () => {
    const { host, last } = await startedGame()
    const questions = last().game.game.rounds.flatMap((board) =>
      board.categories.flatMap((category) => category.questions),
    )
    const withImage = questions.find((question) => question.image !== undefined)
    if (!withImage) throw new Error('test boards have a picture')
    expect(withImage.image?.data).toBeUndefined()
    expect(host.questionImage(withImage.id)).toEqual(PNG)
    expect(host.questionImage('missing')).toBeUndefined()
  })

  it('auto-saves after actions past setup and offers the save after relaunch', async () => {
    const { deps, saves, stored } = await startedGame()
    deps.scheduler.advance(AUTO_SAVE_DEBOUNCE_MS)
    expect(saves.length).toBeGreaterThan(0)

    const relaunched = setup({ saved: stored() as GameSnapshot })
    await relaunched.host.start()
    expect(relaunched.last().savedGame).toEqual(savedGameSummary(stored() as GameSnapshot))
    expect(relaunched.last().savedGame?.teamCount).toBe(3)

    relaunched.host.resumeSavedGame()
    expect(relaunched.last().hasSelectedGame).toBe(true)
    expect(relaunched.last().game.phase).toBe('board')
    expect(relaunched.last().savedGame).toBeUndefined()
  })

  it('discards the save on request', async () => {
    const { stored, deps } = await startedGame()
    deps.scheduler.advance(AUTO_SAVE_DEBOUNCE_MS)
    const relaunched = setup({ saved: stored() as GameSnapshot })
    await relaunched.host.start()
    await relaunched.host.dispatch({ type: 'discardSavedGame' })
    expect(relaunched.last().savedGame).toBeUndefined()
    expect(relaunched.stored()).toBeUndefined()
  })

  it('completes a game: back to launch in one change, sounds stopped, save cleared', async () => {
    const { host, views, sounds, stored, deps, last } = await startedGame()
    await host.dispatch({
      type: 'selectQuestion',
      questionId: firstQuestionId(last()),
      categoryTitle: 'C',
    })
    const before = views.length
    const pending = host.completeGame()
    deps.scheduler.advance(AUTO_SAVE_DEBOUNCE_MS)
    await pending
    expect(last().hasSelectedGame).toBe(false)
    expect(last().game.phase).toBe('setup')
    expect(views.slice(before).every((view) => !view.hasSelectedGame)).toBe(true)
    expect(sounds.at(-1)).toEqual({ kind: 'stopAll' })
    expect(stored()).toBeUndefined()
  })

  it('plays the cue for each phase while a game is selected', async () => {
    const { host, sounds, last } = await startedGame()
    expect(sounds).toContainEqual({ kind: 'music', music: 'board' })
    sounds.length = 0
    await host.dispatch({ type: 'showFinalOpenpardy' })
    expect(last().game.phase).toBe('finalOpenpardyCategory')
    expect(sounds).toEqual([
      { kind: 'stop', effect: 'timer_warning' },
      { kind: 'music', music: null },
      { kind: 'play', effect: 'final_openpardy', fromSeconds: 0 },
    ])
    // The Final question loops the Final music while teams write.
    await host.dispatch({ type: 'revealFinalOpenpardyQuestion' })
    expect(last().game.phase).toBe('finalOpenpardyQuestion')
    expect(sounds.at(-1)).toEqual({ kind: 'music', music: 'final' })
  })

  it('plays the wrong-answer sound when a score is marked wrong', async () => {
    const { host, sounds, last } = await startedGame()
    const teamId = last().game.game.teams[0]?.id ?? ''
    sounds.length = 0
    await host.dispatch({ type: 'adjustScore', teamId, amount: -200, reason: 'incorrect' })
    expect(sounds).toEqual([{ kind: 'play', effect: 'incorrect', fromSeconds: 0 }])
    expect(last().game.game.teams[0]?.score).toBe(-200)
  })

  it('replaces a running game without asking (the windows confirm first)', async () => {
    const { host, sounds, last } = await startedGame()
    sounds.length = 0
    host.startGame(makeTestBoards())
    expect(sounds[0]).toEqual({ kind: 'stopAll' })
    expect(last().hasSelectedGame).toBe(true)
    expect(last().game.phase).toBe('setup')
  })

  it('shows the walkthrough on first launch only, and never over a game', async () => {
    const first = setup({ seen: false })
    await first.host.start()
    expect(first.last().walkthroughPresented).toBe(true)
    await first.host.dispatch({ type: 'finishWalkthrough' })
    expect(first.last().walkthroughPresented).toBe(false)
    expect(first.seen()).toBe(true)

    const { host, last } = await startedGame()
    await host.dispatch({ type: 'requestWalkthrough' })
    expect(last().walkthroughPresented).toBe(false)
  })

  it('opens the Display on request', async () => {
    const { host, displayShown } = setup()
    await host.dispatch({ type: 'showDisplay' })
    expect(displayShown()).toBe(1)
  })

  it('never logs clue or response text', async () => {
    const { host, last } = await startedGame()
    const question = firstQuestion(last())
    // Store intents run synchronously inside dispatch, so captureLogs sees them.
    const { messages } = captureLogs(() => {
      void host.dispatch({ type: 'selectQuestion', questionId: question.id, categoryTitle: 'C' })
      void host.dispatch({ type: 'revealAnswer' })
      void host.dispatch({ type: 'showBoard' })
    })
    expect(messages.length).toBeGreaterThan(0)
    const text = messages.join('\n')
    expect(text).not.toContain(question.clue)
    expect(text).not.toContain(question.response)
  })
})

/** Lets queued buzzer starts and stops finish (the fake backend resolves at once). */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve))
}

/** A host with phone buzzers on a fake backend. */
function setupWithBuzzers(options: { enabled?: boolean } = {}) {
  const backend = new FakeBuzzerBackend()
  let enabled = options.enabled ?? true
  const copied: string[] = []
  const buzzer = new BuzzerState({ createBackend: () => backend, enabled: () => enabled })
  const deps = makeTestDeps()
  const host = new GameHost({
    ...deps,
    saveStore: {
      save: () => Promise.resolve(),
      load: () => Promise.resolve(undefined),
      clear: () => Promise.resolve(),
    },
    sound: () => undefined,
    loadBuiltIn: () => Promise.resolve(makeTestBoards()),
    showDisplay: () => undefined,
    walkthroughSeen: { seen: () => true, markSeen: () => undefined },
    buzzer,
    buzzersEnabled: () => enabled,
    setBuzzersEnabled: (value) => {
      enabled = value
      return Promise.resolve()
    },
    copyText: (text) => copied.push(text),
  })
  const calls = (kind: FakeBackendCall['call']) =>
    backend.calls.filter((entry) => entry.call === kind)
  return { host, backend, buzzer, calls, copied, teams: () => host.store.game.teams }
}

async function playingWithBuzzers(options: { enabled?: boolean } = {}) {
  const context = setupWithBuzzers(options)
  await context.host.dispatch({ type: 'playBuiltIn', gameId: 'classic.json' })
  await context.host.dispatch({ type: 'startGame' })
  await settle()
  return context
}

describe('GameHost buzzers', () => {
  it('arms on a normal question, is unavailable on a Daily Double, disabled elsewhere', () => {
    expect(buzzerModeFor('question', undefined)).toBe('armed')
    expect(buzzerModeFor('question', 'T')).toBe('unavailable')
    expect(buzzerModeFor('dailyDouble', 'T')).toBe('unavailable')
    expect(buzzerModeFor('board', undefined)).toBe('disabled')
    expect(buzzerModeFor('setup', undefined)).toBe('disabled')
  })

  it('syncs the game, then starts the server when a game is selected', async () => {
    const { host, backend, teams } = setupWithBuzzers()
    await host.dispatch({ type: 'playBuiltIn', gameId: 'classic.json' })
    await settle()
    expect(host.view().buzzer.isRunning).toBe(true)
    expect(host.view().buzzer.joinCode).toBe('AAAAAA')
    expect(host.view().availability.canOpenBuzzers).toBe(true)
    expect(backend.callsSinceStart.slice(0, 3)).toEqual([
      {
        call: 'teams',
        teams: teams().map((team) => ({
          id: team.id,
          name: team.name,
          color: team.color,
          claimed: false,
        })),
      },
      { call: 'scores', scores: Object.fromEntries(teams().map((team) => [team.id, 0])) },
      { call: 'mode', mode: 'disabled' },
    ])
  })

  it('stops the server when the game is completed', async () => {
    const { host, calls } = await playingWithBuzzers()
    await host.dispatch({ type: 'completeGame' })
    await settle()
    expect(host.view().buzzer.isRunning).toBe(false)
    expect(calls('stop').length).toBeGreaterThan(0)
  })

  it('gets a new PIN when another game replaces this one', async () => {
    const { host } = await playingWithBuzzers()
    host.startGame(makeTestBoards())
    await settle()
    expect(host.view().buzzer.joinCode).toBe('BBBBBB')
  })

  it('forwards team renames but not score changes as team syncs', async () => {
    const { host, backend, teams } = await playingWithBuzzers()
    const teamId = teams()[0]?.id ?? ''
    backend.clearCalls()
    await host.dispatch({ type: 'adjustScore', teamId, amount: 200, reason: 'hostEdit' })
    expect(backend.calls.filter((entry) => entry.call === 'teams')).toEqual([])
    expect(backend.calls).toContainEqual({
      call: 'scores',
      scores: Object.fromEntries(teams().map((team) => [team.id, team.score])),
    })
    await host.dispatch({ type: 'renameTeam', teamId, name: 'Owls' })
    expect(backend.calls.filter((entry) => entry.call === 'teams')).toHaveLength(1)
  })

  it('arms on a clue, starts the response timer on a buzz and judges through the buzzers', async () => {
    const { host, backend, teams } = await playingWithBuzzers()
    const question = firstQuestion(host.view())
    const teamId = teams()[0]?.id ?? ''
    backend.clearCalls()
    await host.dispatch({ type: 'selectQuestion', questionId: question.id, categoryTitle: 'C' })
    expect(backend.calls).toContainEqual({ call: 'mode', mode: 'armed' })

    backend.emit({ kind: 'firstBuzz', teamId })
    expect(host.store.answeringTeamId).toBe(teamId)
    expect(backend.calls).toContainEqual({
      call: 'responseTimer',
      teamId,
      seconds: host.store.responseSeconds,
    })
    expect(host.view().buzzer.firstBuzzTeamId).toBe(teamId)

    await host.dispatch({ type: 'judgeResponse', teamId, isCorrect: false })
    expect(backend.calls).toContainEqual({ call: 'wrong', teamId })
    expect(backend.calls).toContainEqual({ call: 'responseTimer', teamId: undefined, seconds: 5 })
    await host.dispatch({ type: 'judgeResponse', teamId, isCorrect: true })
    expect(backend.calls).toContainEqual({ call: 'correct' })

    await host.dispatch({ type: 'showBoard' })
    expect(backend.calls).toContainEqual({ call: 'mode', mode: 'disabled' })
  })

  it('does not touch the buzzers when judging a Daily Double', async () => {
    const { host, backend, teams } = await playingWithBuzzers()
    const dailyDouble = host.view().game.game.rounds[0]?.categories[0]?.questions[2]
    if (!dailyDouble?.isDailyDouble) throw new Error('fixture has a Daily Double')
    const teamId = teams()[0]?.id ?? ''
    await host.dispatch({ type: 'selectQuestion', questionId: dailyDouble.id, categoryTitle: 'C' })
    expect(backend.calls).toContainEqual({ call: 'mode', mode: 'unavailable' })
    backend.clearCalls()
    await host.dispatch({ type: 'judgeResponse', teamId, isCorrect: true })
    expect(backend.calls.filter((entry) => entry.call === 'correct')).toEqual([])
  })

  it('opens wagering on phones in the Final category and takes phone wagers', async () => {
    const { host, backend, teams } = await playingWithBuzzers()
    const [first, second] = teams()
    if (!first || !second) throw new Error('fixture has teams')
    await host.dispatch({ type: 'adjustScore', teamId: first.id, amount: 1000, reason: 'hostEdit' })
    await host.dispatch({ type: 'showFinalOpenpardy' })
    expect(host.store.phase).toBe('finalOpenpardyCategory')
    expect(backend.calls).toContainEqual({
      call: 'openWagering',
      limits: host.store.finalWagerLimits,
      wagers: {},
    })

    backend.emit({ kind: 'wager', submission: { teamId: first.id, amount: 600 } })
    expect(host.store.finalOpenpardyWagers[first.id]).toBe(600)

    // A host edit reaches the phone, clamped by the game.
    await host.dispatch({ type: 'setFinalWager', teamId: first.id, amount: 5000 })
    expect(backend.calls.at(-1)).toEqual({ call: 'setWager', teamId: first.id, amount: 1000 })

    // Answering opens with the clue, and phone answers are stored.
    await host.dispatch({ type: 'revealFinalOpenpardyQuestion' })
    expect(backend.calls).toContainEqual({ call: 'closeWagering' })
    expect(backend.calls).toContainEqual({ call: 'answering', window: 'open', answers: {} })
    backend.emit({ kind: 'answer', submission: { teamId: first.id, answer: 'What is Ohio?' } })
    expect(host.store.finalOpenpardyAnswers[first.id]).toBe('What is Ohio?')
  })

  it('hides the join screen when the phase changes and only allows it past setup', async () => {
    const { host } = setupWithBuzzers()
    await host.dispatch({ type: 'playBuiltIn', gameId: 'classic.json' })
    await settle()
    await host.dispatch({ type: 'buzzerSetJoinScreen', visible: true })
    expect(host.view().buzzer.isJoinScreenOnDisplay).toBe(false)
    await host.dispatch({ type: 'startGame' })
    await host.dispatch({ type: 'buzzerSetJoinScreen', visible: true })
    expect(host.view().buzzer.isJoinScreenOnDisplay).toBe(true)
    const question = firstQuestion(host.view())
    await host.dispatch({ type: 'selectQuestion', questionId: question.id, categoryTitle: 'C' })
    expect(host.view().buzzer.isJoinScreenOnDisplay).toBe(false)
  })

  it('stops and restarts the server when buzzers are turned off and on mid-game', async () => {
    const { host } = await playingWithBuzzers()
    await host.dispatch({ type: 'setBuzzersEnabled', enabled: false })
    expect(host.view().buzzer.isRunning).toBe(false)
    expect(host.view().availability.canOpenBuzzers).toBe(false)
    await host.dispatch({ type: 'setBuzzersEnabled', enabled: true })
    expect(host.view().buzzer.isRunning).toBe(true)
    expect(host.view().buzzer.joinCode).toBe('BBBBBB')
  })

  it('does not start the server when buzzers are off', async () => {
    const { host, calls } = await playingWithBuzzers({ enabled: false })
    expect(calls('start')).toEqual([])
    expect(host.view().availability.canOpenBuzzers).toBe(false)
  })

  it('removes a phone, copies the join link and restarts on request', async () => {
    const { host, backend, copied, teams } = await playingWithBuzzers()
    const teamId = teams()[0]?.id ?? ''
    await host.dispatch({ type: 'buzzerRemovePhone', teamId })
    expect(backend.calls.at(-1)).toEqual({ call: 'removePhone', teamId })
    await host.dispatch({ type: 'buzzerCopyJoinLink' })
    expect(copied).toEqual(['http://192.168.1.20:8472?code=AAAAAA'])
    await host.dispatch({ type: 'buzzerRestart' })
    expect(host.view().buzzer.joinCode).toBe('BBBBBB')
  })

  it('never logs the Game PIN or a Final answer', async () => {
    const { host, backend, teams } = await playingWithBuzzers()
    const teamId = teams()[0]?.id ?? ''
    await host.dispatch({ type: 'adjustScore', teamId, amount: 1000, reason: 'hostEdit' })
    await host.dispatch({ type: 'showFinalOpenpardy' })
    const { messages } = captureLogs(() => {
      void host.dispatch({ type: 'revealFinalOpenpardyQuestion' })
      backend.emit({ kind: 'answer', submission: { teamId, answer: 'What is Ohio?' } })
      void host.dispatch({ type: 'buzzerCopyJoinLink' })
    })
    expect(messages.length).toBeGreaterThan(0)
    const text = messages.join('\n')
    expect(text).not.toContain('Ohio')
    expect(text).not.toContain('AAAAAA')
  })
})

function firstQuestion(view: AppView) {
  const question = view.game.game.rounds[0]?.categories[0]?.questions[0]
  if (!question) throw new Error('board has a question')
  return question
}

function firstQuestionId(view: AppView): string {
  return firstQuestion(view).id
}
