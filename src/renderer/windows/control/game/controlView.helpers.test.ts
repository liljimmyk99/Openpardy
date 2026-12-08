import { describe, expect, it } from 'vitest'
import { makeStore, team } from '../../../../core/game/testing'
import { sampleBoard } from '../../../../core/model/fixtures'
import {
  clampDailyDoubleWager,
  dailyDoubleMaxWager,
  navSubtitle,
  navTitle,
  navTitleKey,
  parseWager,
  remainingMs,
  teamStripMode,
  timerProgress,
  unplayedCount,
} from './controlView.helpers'

describe('control view helpers', () => {
  it('names each phase', () => {
    expect(navTitleKey('answer')).toBe('control.nav_title.question')
    expect(navTitleKey('finalOpenpardyAnswer')).toBe('control.nav_title.final_openpardy_question')
  })

  it('shows round progress on the board and the clue on a question', () => {
    const { store } = makeStore({ phase: 'board' })
    expect(navTitle(store.getState())).toBe(store.game.rounds[0]?.title)
    expect(navSubtitle(store.getState())).toBe('Round 1 of 1 · 30 clues left')
    const question = store.game.rounds[0]?.categories
      .flatMap((category) => category.questions)
      .find((candidate) => !candidate.isDailyDouble)
    if (!question) throw new Error('sample board')
    store.selectQuestion(question.id, 'Rivers')
    expect(navSubtitle(store.getState())).toBe(`Rivers · $${question.value}`)
    expect(unplayedCount(store.game.rounds[0])).toBe(29)
  })

  it('picks the score strip mode by phase', () => {
    expect(teamStripMode(makeStore({ phase: 'board' }).store.getState())).toEqual({
      kind: 'manual',
    })
    expect(teamStripMode(makeStore({ phase: 'setup' }).store.getState())).toBeUndefined()
    expect(teamStripMode(makeStore({ phase: 'dailyDouble' }).store.getState())).toEqual({
      kind: 'readOnly',
    })
  })

  it('scores a Daily Double for the wager and only for its team', () => {
    const a = team('A', 300)
    const { store } = makeStore({ phase: 'board', teams: [a] })
    const question = store.game.rounds[0]?.categories[0]?.questions[0]
    if (!question) throw new Error('sample board')
    store.selectQuestion(question.id, 'C')
    store.submitDailyDoubleWager(a.id, 750)
    expect(teamStripMode(store.getState())).toEqual({
      kind: 'clue',
      amount: 750,
      dailyDoubleTeamId: a.id,
    })
  })

  it('limits a Daily Double wager like Macpardy', () => {
    const r1 = sampleBoard(() => 'x')
    expect(dailyDoubleMaxWager(team('A', 300), r1)).toBe(1000)
    expect(dailyDoubleMaxWager(team('A', 4200), r1)).toBe(4200)
    expect(dailyDoubleMaxWager(team('A', 0), { ...r1, round: 'doubleOpenpardy' })).toBe(2000)
    expect(dailyDoubleMaxWager(undefined, r1)).toBe(1000)
    expect(parseWager(' 600 ', 400)).toBe(600)
    expect(parseWager('6x', 400)).toBe(400)
    expect(clampDailyDoubleWager(1, 1000)).toBe(5)
    expect(clampDailyDoubleWager(5000, 1000)).toBe(1000)
  })

  it('computes remaining time from the anchor', () => {
    const running = { remainingAtAnchorMs: 10_000, anchorAt: 1_000, running: true }
    expect(remainingMs(running, 4_000)).toBe(7_000)
    expect(remainingMs(running, 20_000)).toBe(0)
    expect(remainingMs({ ...running, running: false }, 4_000)).toBe(10_000)
    expect(timerProgress(15_000, 7_500)).toBe(0.5)
    expect(timerProgress(15_000, 20_000)).toBe(1)
  })
})
