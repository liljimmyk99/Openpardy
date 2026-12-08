// The auto-save format (PORTING.md §4.3), and Macpardy QuestionImageAutoSaveTests' encoding case.
import { describe, expect, it } from 'vitest'
import { sequentialIds } from '../util/ids'
import { sampleBoard, sampleTeams } from './fixtures'
import { SNAPSHOT_SCHEMA_VERSION, type GameSnapshot } from './snapshot'
import { decodeSnapshot, encodeSnapshot, SnapshotDecodeError } from './snapshotCodec'

function snapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  const newId = sequentialIds()
  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    savedAt: '2026-12-08T10:00:00.123Z',
    game: { rounds: [sampleBoard(newId)], currentRound: 0, teams: sampleTeams(newId) },
    phase: 'board',
    dailyDoubleWager: 0,
    finalOpenpardyWagers: {},
    ...overrides,
  }
}

const teamIds = (s: GameSnapshot): string[] => s.game.teams.map((team) => team.id)

describe('snapshotCodec', () => {
  it('embeds image data', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 250])
    const base = snapshot()
    const [board] = base.game.rounds
    if (board === undefined) throw new Error('no board')
    const withImage: GameSnapshot = {
      ...base,
      game: {
        ...base.game,
        rounds: [
          {
            ...board,
            categories: board.categories.map((category, ci) => ({
              ...category,
              questions: category.questions.map((question, qi) =>
                ci === 0 && qi === 0
                  ? { ...question, image: { path: 'images/q.png', data: png } }
                  : question,
              ),
            })),
          },
        ],
      },
    }
    const text = encodeSnapshot(withImage)
    expect(text).toContain('"data" : "iVBORwECA\\/o="')
    expect(decodeSnapshot(text).game.rounds[0]?.categories[0]?.questions[0]?.image?.data).toEqual(
      png,
    )
  })

  it('writes Macpardy keys, phase raw values and whole-second dates', () => {
    const base = snapshot()
    const [a, b] = teamIds(base)
    const text = encodeSnapshot({
      ...base,
      phase: 'finalOpenpardyAnswer',
      currentQuestionId: 'ABCDEF01-0000-4000-8000-000000000001',
      dailyDoubleTeamId: a ?? '',
      finalOpenpardyWagers: { [a ?? '']: 500, [b ?? '']: 0 },
      finalOpenpardyAnswers: { [a ?? '']: 'What is Paris?' },
      finalOpenpardyRevealedTeamId: a ?? '',
    })
    expect(text).toContain('"phase" : "Final Macpardy Answer"')
    expect(text).toContain('"savedAt" : "2026-12-08T10:00:00Z"')
    expect(text).toContain('"currentQuestionID" : "ABCDEF01-0000-4000-8000-000000000001"')
    expect(text).toContain('"finalMacpardyWagers" : {')
    expect(text).toContain('"finalMacpardyAnswers"')
    expect(text).toContain('"finalMacpardyRevealedTeamID"')
    expect(text).toContain('"dailyDoubleTeamID"')
    expect(text).not.toContain('Openpardy')
  })

  it('round-trips every field', () => {
    const base = snapshot()
    const [a] = teamIds(base)
    const full: GameSnapshot = {
      ...base,
      savedAt: '2026-12-08T10:00:00Z',
      phase: 'dailyDouble',
      currentQuestionId: base.game.rounds[0]?.categories[0]?.questions[0]?.id ?? '',
      currentCategoryTitle: 'Science',
      dailyDoubleTeamId: a ?? '',
      dailyDoubleWager: 800,
      finalOpenpardyWagers: { [a ?? '']: 300 },
      finalOpenpardyAnswers: { [a ?? '']: 'answer' },
      finalOpenpardyRevealedTeamId: a ?? '',
    }
    expect(decodeSnapshot(encodeSnapshot(full))).toEqual(full)
  })

  it('leaves optional fields out when they are missing', () => {
    const text = encodeSnapshot(snapshot())
    expect(text).not.toContain('currentQuestionID')
    expect(text).not.toContain('finalMacpardyAnswers')
    expect(decodeSnapshot(text).finalOpenpardyAnswers).toBeUndefined()
  })

  it("reads Swift's flat-array form of UUID maps", () => {
    const base = snapshot()
    const [a, b] = teamIds(base)
    const object = JSON.parse(encodeSnapshot(base)) as Record<string, unknown>
    object['finalMacpardyWagers'] = [a?.toLowerCase(), 400, b, 0]
    object['finalMacpardyAnswers'] = [a, 'Paris']
    const decoded = decodeSnapshot(JSON.stringify(object))
    expect(decoded.finalOpenpardyWagers).toEqual({ [a ?? '']: 400, [b ?? '']: 0 })
    expect(decoded.finalOpenpardyAnswers).toEqual({ [a ?? '']: 'Paris' })
  })

  it('rejects a save that is not a snapshot', () => {
    expect(() => decodeSnapshot('{ broken')).toThrow(SnapshotDecodeError)
    const object = JSON.parse(encodeSnapshot(snapshot())) as Record<string, unknown>
    object['phase'] = 'Overtime'
    expect(() => decodeSnapshot(JSON.stringify(object))).toThrow(SnapshotDecodeError)
  })
})
