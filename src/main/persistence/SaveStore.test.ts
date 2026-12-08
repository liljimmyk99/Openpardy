// Ported from Macpardy QuestionImageAutoSaveTests, plus the GameSaveStore rules.
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { makeStore } from '../../core/game/testing'
import { captureLogs } from '../../core/logging/captureLogs'
import { sampleBoard, sampleTeams } from '../../core/model/fixtures'
import type { GameSnapshot } from '../../core/model/snapshot'
import { SNAPSHOT_SCHEMA_VERSION } from '../../core/model/snapshot'
import { sequentialIds } from '../../core/util/ids'
import { readGame, writePackage } from '../boards/BoardPackage'
import { withQuestion } from '../testing/boards'
import { makeImage } from '../testing/testImages'
import { SAVE_FILE_NAME, SaveStore } from './SaveStore'

const temps: string[] = []
async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'openpardy-save-'))
  temps.push(dir)
  return dir
}
afterEach(async () => {
  await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function snapshotOf(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  const newId = sequentialIds()
  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    savedAt: '2026-12-08T10:00:00.000Z',
    game: { rounds: [sampleBoard(newId)], currentRound: 0, teams: sampleTeams(newId) },
    phase: 'board',
    dailyDoubleWager: 0,
    finalOpenpardyWagers: {},
    ...overrides,
  }
}

describe('SaveStore', () => {
  it('resumes without images', async () => {
    const store = new SaveStore({ baseDirectory: await tempDir() })
    const snapshot = snapshotOf()
    await store.save(snapshot)
    const loaded = await store.load()
    expect(loaded?.game).toEqual(snapshot.game)
    expect(loaded?.savedAt).toBe('2026-12-08T10:00:00Z')
  })

  it('resumes with an image after the board file is deleted', async () => {
    const dir = await tempDir()
    const png = await makeImage(64, 48)
    const boards = withQuestion([sampleBoard(sequentialIds())], [0, 1, 2], (q) => ({
      ...q,
      image: { path: 'images/draft.png', data: png },
    }))

    // Save the board as a package, then open it like the app does.
    const boardFile = path.join(dir, 'game.openpardy')
    await writeFile(boardFile, writePackage(boards))
    const opened = readGame(await readFile(boardFile)).boards

    const { store: game } = makeStore({ rounds: () => opened })
    const category = opened[0]?.categories[1]
    const question = category?.questions[2]
    const snapshot = {
      ...game.makeSnapshot(),
      phase: 'question' as const,
      ...(question ? { currentQuestionId: question.id } : {}),
      ...(category ? { currentCategoryTitle: category.title } : {}),
    }
    const store = new SaveStore({ baseDirectory: path.join(dir, 'save') })
    await store.save(snapshot)

    // The original board file goes away; resume must not need it.
    await rm(boardFile)

    const loaded = await store.load()
    if (loaded === undefined) throw new Error('no save')
    const { store: resumed } = makeStore()
    resumed.restore(loaded)
    const restored = resumed.makeSnapshot()
    expect(restored.phase).toBe('question')
    expect(restored.currentQuestionId).toBe(question?.id)
    expect(restored.game.rounds[0]?.categories[1]?.questions[2]?.image?.data).toEqual(png)
  })

  it('writes atomically, leaving no temp files', async () => {
    const dir = await tempDir()
    const store = new SaveStore({ baseDirectory: dir })
    await Promise.all([store.save(snapshotOf()), store.save(snapshotOf({ phase: 'question' }))])
    expect(await readdir(dir)).toEqual([SAVE_FILE_NAME])
    expect((await store.load())?.phase).toBe('question')
  })

  it('returns nothing when there is no save', async () => {
    expect(await new SaveStore({ baseDirectory: await tempDir() }).load()).toBeUndefined()
  })

  it('discards a corrupt save', async () => {
    const dir = await tempDir()
    await writeFile(path.join(dir, SAVE_FILE_NAME), '{ not json')
    expect(await new SaveStore({ baseDirectory: dir }).load()).toBeUndefined()
    expect(await readdir(dir)).toEqual([])
  })

  it('discards a save with another schema version', async () => {
    const dir = await tempDir()
    const store = new SaveStore({ baseDirectory: dir })
    await store.save(snapshotOf({ schemaVersion: SNAPSHOT_SCHEMA_VERSION + 1 }))
    expect(await store.load()).toBeUndefined()
    expect(await readdir(dir)).toEqual([])
  })

  it('clears the save', async () => {
    const dir = await tempDir()
    const store = new SaveStore({ baseDirectory: dir })
    await store.save(snapshotOf())
    await store.clear()
    expect(await store.load()).toBeUndefined()
    await store.clear() // nothing to clear is fine
  })

  it('never logs clue, response or Final answer text', async () => {
    const store = new SaveStore({ baseDirectory: await tempDir() })
    const teams = sampleTeams(sequentialIds('BBBBBBBB'))
    const snapshot = snapshotOf({
      finalOpenpardyAnswers: { [teams[0]?.id ?? '']: 'Secret final answer' },
    })
    let saved: Promise<unknown> = Promise.resolve()
    const { messages } = captureLogs(() => {
      saved = store.save(snapshot)
    })
    await saved
    const loadLogs = captureLogs(() => {
      saved = store.load()
    })
    await saved
    const text = [...messages, ...loadLogs.messages].join('\n')
    const clue = snapshot.game.rounds[0]?.categories[0]?.questions[0]?.clue ?? 'missing'
    expect(text).not.toContain(clue)
    expect(text).not.toContain('Secret final answer')
  })
})
