import { describe, expect, it } from 'vitest'
import type { Game } from '../model/game'
import { makeQuestion } from '../model/question'
import { clueLabel, roundLabel, scoreSummary, teamLabel } from './labels'
import { team } from './testing'

const red = team('Red', 400)
const blue = team('Blue')
const question = makeQuestion({
  id: 'Q1',
  value: 400,
  clue: 'secret clue',
  response: 'secret answer',
})
const game: Game = {
  rounds: [
    {
      id: 'B1',
      title: 'Round One',
      round: 'openpardy',
      categories: [
        { id: 'C0', title: 'Lakes', questions: [] },
        {
          id: 'C1',
          title: 'Rivers',
          questions: [makeQuestion({ id: 'Q0', value: 200, clue: '', response: '' }), question],
        },
      ],
    },
  ],
  currentRound: 0,
  teams: [red, blue],
}

describe('labels', () => {
  it('names teams by number and name', () => {
    expect(teamLabel(game, blue.id)).toBe("Team 2 'Blue'")
    expect(teamLabel(game, undefined)).toBe('none')
    expect(teamLabel(game, 'gone')).toBe('removed team')
  })

  it('locates a clue without its text', () => {
    expect(clueLabel(game, question, undefined)).toBe("R1 · 'Rivers' · $400 (C2 row 2)")
    expect(clueLabel(game, { ...question, isDailyDouble: true }, undefined)).toBe(
      "R1 · 'Rivers' · $400 · Daily Double (C2 row 2)",
    )
    expect(clueLabel(game, undefined, undefined)).toBe('none')
    expect(
      clueLabel(game, makeQuestion({ id: 'X', value: 0, clue: '', response: '' }), 'Art'),
    ).toBe("Final · 'Art' (placeholder clue)")
  })

  it('names rounds and sums up scores', () => {
    expect(roundLabel(game, 0)).toBe("1 R1 'Round One'")
    expect(roundLabel(game, 3)).toBe('4')
    expect(scoreSummary(game)).toBe("Team 1 'Red' $400, Team 2 'Blue' $0")
  })
})
