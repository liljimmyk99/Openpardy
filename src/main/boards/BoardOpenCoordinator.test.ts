// Ported from Macpardy BoardOpenCoordinatorTests (every case), plus stale answers and logging.
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { captureLogsAsync } from '../../core/logging/captureLogs'
import { createLogger, discardLogs } from '../../core/logging/logger'
import type { OpenpardyBoard } from '../../core/model/board'
import { fixedClock } from '../../core/util/clock'
import type { BoardDraft } from '../../core/board/boardDraft'
import type { BoardOpenPrompt } from '../../shared/ipc'
import { deps as loadDeps, makeTestBoards } from '../testing/boards'
import { writeJsonBoard } from './BoardPackage'
import { BoardOpenCoordinator } from './BoardOpenCoordinator'
import { memoryRecentsStorage, RecentBoards } from './RecentBoards'

interface Harness {
  readonly coordinator: BoardOpenCoordinator
  readonly recents: RecentBoards
  readonly prompts: BoardOpenPrompt[]
  readonly started: OpenpardyBoard[][]
  readonly edited: BoardDraft[]
  /** The id of the last question asked. */
  readonly lastId: () => number
}

async function harness(
  options: {
    readonly files?: Record<string, Uint8Array>
    readonly gameRunning?: boolean
    readonly unsavedEdits?: boolean
    readonly picked?: string
  } = {},
): Promise<Harness> {
  const files = options.files ?? {}
  const recents = await RecentBoards.create(memoryRecentsStorage())
  const prompts: BoardOpenPrompt[] = []
  const started: OpenpardyBoard[][] = []
  const edited: BoardDraft[] = []
  const coordinator = new BoardOpenCoordinator({
    recents,
    loadDeps: loadDeps(),
    log: createLogger('database', { clock: fixedClock(), sink: discardLogs }),
    readFile: (filePath) => {
      const bytes = files[filePath]
      return bytes === undefined
        ? Promise.reject(new Error(`ENOENT: no such file ${filePath}`))
        : Promise.resolve(bytes)
    },
    isReadable: (filePath) => Promise.resolve(files[filePath] !== undefined),
    pickFile: () => Promise.resolve(options.picked),
    isGameRunning: () => options.gameRunning ?? false,
    startGame: (boards) => {
      started.push(boards)
    },
    editorHasUnsavedEdits: () => options.unsavedEdits ?? false,
    openInEditor: (draft) => {
      edited.push(draft)
    },
    prompt: (prompt) => {
      prompts.push(prompt)
    },
  })
  const lastId = () => {
    const last = prompts.at(-1)
    if (last === undefined || last.kind === 'loadError') throw new Error('no open question')
    return last.id
  }
  return { coordinator, recents, prompts, started, edited, lastId }
}

// Open Recent keeps resolved paths: `/b/Night.json` is `D:\b\Night.json` on Windows.
const board = writeJsonBoard(makeTestBoards(), 'Trivia Night')

describe('BoardOpenCoordinator', () => {
  it('asks Play or Edit for a picked file', async () => {
    const h = await harness({ files: { '/b/Night.json': board }, picked: '/b/Night.json' })
    await h.coordinator.requestImport()
    expect(h.prompts).toEqual([{ kind: 'choose', id: 1, fileName: 'Night.json' }])
  })

  it('does nothing when the picker is cancelled', async () => {
    const h = await harness()
    await h.coordinator.requestImport()
    expect(h.prompts).toEqual([])
  })

  it('plays the board and notes it in Open Recent', async () => {
    const h = await harness({ files: { '/b/Night.json': board } })
    h.coordinator.open('/b/Night.json')
    await h.coordinator.answer({ id: h.lastId(), choice: 'play' })
    expect(h.started).toHaveLength(1)
    expect(h.started[0]?.length).toBe(3)
    expect(h.recents.paths).toEqual([path.resolve('/b/Night.json')])
  })

  it('asks before ending a game in progress, and only then starts', async () => {
    const h = await harness({ files: { '/b/Night.json': board }, gameRunning: true })
    h.coordinator.open('/b/Night.json')
    await h.coordinator.answer({ id: h.lastId(), choice: 'play' })
    expect(h.prompts.at(-1)).toMatchObject({ kind: 'confirmReplace', fileName: 'Night.json' })
    expect(h.started).toHaveLength(0)
    await h.coordinator.answer({ id: h.lastId(), choice: 'confirm' })
    expect(h.started).toHaveLength(1)
  })

  it('leaves the game alone when the replacement is cancelled', async () => {
    const h = await harness({ files: { '/b/Night.json': board }, gameRunning: true })
    h.coordinator.open('/b/Night.json')
    await h.coordinator.answer({ id: h.lastId(), choice: 'play' })
    await h.coordinator.answer({ id: h.lastId(), choice: 'cancel' })
    expect(h.started).toHaveLength(0)
    expect(h.recents.paths).toEqual([])
  })

  it('opens the board in the editor without touching a running game', async () => {
    const h = await harness({ files: { '/b/Night.json': board }, gameRunning: true })
    h.coordinator.open('/b/Night.json')
    await h.coordinator.answer({ id: h.lastId(), choice: 'edit' })
    expect(h.edited).toHaveLength(1)
    expect(h.started).toHaveLength(0)
    expect(h.recents.paths).toEqual([path.resolve('/b/Night.json')])
  })

  it('asks before replacing unsaved edits in the editor', async () => {
    const h = await harness({ files: { '/b/Night.json': board }, unsavedEdits: true })
    h.coordinator.open('/b/Night.json')
    await h.coordinator.answer({ id: h.lastId(), choice: 'edit' })
    expect(h.prompts.at(-1)).toMatchObject({ kind: 'confirmDiscardEdits' })
    expect(h.edited).toHaveLength(0)
    await h.coordinator.answer({ id: h.lastId(), choice: 'confirm' })
    expect(h.edited).toHaveLength(1)
  })

  it('plays a CSV board through the editor loader', async () => {
    const csv = new TextEncoder().encode('round,category,value,question,answer\n')
    const h = await harness({ files: { '/b/bad.csv': csv } })
    h.coordinator.open('/b/bad.csv')
    await h.coordinator.answer({ id: h.lastId(), choice: 'play' })
    expect(h.started).toHaveLength(0)
    expect(h.prompts.at(-1)).toMatchObject({ kind: 'loadError', fileName: 'bad.csv' })
  })

  it('shows the load error and drops a missing file from Open Recent', async () => {
    const h = await harness()
    await h.recents.note('/b/Gone.json')
    h.coordinator.open('/b/Gone.json')
    await h.coordinator.answer({ id: h.lastId(), choice: 'play' })
    expect(h.prompts.at(-1)).toMatchObject({ kind: 'loadError', fileName: 'Gone.json' })
    expect(h.recents.paths).toEqual([])
  })

  it('keeps an unreadable-but-present file in Open Recent', async () => {
    const h = await harness({ files: { '/b/broken.json': new TextEncoder().encode('{') } })
    await h.recents.note('/b/broken.json')
    h.coordinator.open('/b/broken.json')
    await h.coordinator.answer({ id: h.lastId(), choice: 'play' })
    expect(h.prompts.at(-1)).toMatchObject({ kind: 'loadError' })
    expect(h.recents.paths).toEqual([path.resolve('/b/broken.json')])
  })

  it('ignores answers to a question that is no longer open', async () => {
    const h = await harness({ files: { '/b/A.json': board, '/b/B.json': board } })
    h.coordinator.open('/b/A.json')
    const first = h.lastId()
    h.coordinator.open('/b/B.json')
    await h.coordinator.answer({ id: first, choice: 'play' })
    expect(h.started).toHaveLength(0)
    await h.coordinator.answer({ id: h.lastId(), choice: 'play' })
    expect(h.recents.paths).toEqual([path.resolve('/b/B.json')])
  })

  it('logs file names but never clue or answer text', async () => {
    const h = await harness({ files: { '/b/Night.json': board } })
    const logs = await captureLogsAsync(async () => {
      h.coordinator.open('/b/Night.json')
      await h.coordinator.answer({ id: h.lastId(), choice: 'play' })
    })
    const text = logs.messages.join('\n')
    expect(text).toContain('Night.json')
    expect(text).not.toMatch(/Clue 1-|Answer 1-|Final answer/)
  })
})
