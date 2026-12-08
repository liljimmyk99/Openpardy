import { describe, expect, it } from 'vitest'
import { captureLogs } from '../../core/logging/captureLogs'
import { makeTestDeps } from '../../core/game/testing'
import type { GameSnapshot } from '../../core/model/snapshot'
import type { AppView, SoundCommand } from '../../shared/ipc'
import { makeTestBoards } from '../testing/boards'
import { AUTO_SAVE_DEBOUNCE_MS } from './AutoSaver'
import { GameHost, savedGameSummary } from './GameHost'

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
    expect(sounds).toContainEqual({ kind: 'music', on: true })
    sounds.length = 0
    await host.dispatch({ type: 'showFinalOpenpardy' })
    expect(last().game.phase).toBe('finalOpenpardyCategory')
    expect(sounds).toEqual([
      { kind: 'stop', effect: 'timer_warning' },
      { kind: 'music', on: false },
      { kind: 'play', effect: 'final_openpardy', fromSeconds: 0 },
    ])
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

function firstQuestion(view: AppView) {
  const question = view.game.game.rounds[0]?.categories[0]?.questions[0]
  if (!question) throw new Error('board has a question')
  return question
}

function firstQuestionId(view: AppView): string {
  return firstQuestion(view).id
}
