// Ported from Macpardy RecentBoardsTests, plus the JSON file storage.
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { captureLogs } from '../../core/logging/captureLogs'
import {
  fileRecentsStorage,
  memoryRecentsStorage,
  RecentBoards,
  type OsRecents,
} from './RecentBoards'

const file = (name: string): string => path.resolve('/tmp', `${name}.macpardy`)
const names = (recents: RecentBoards): string[] =>
  recents.paths.map((entry) => path.basename(entry))

describe('RecentBoards', () => {
  it('tells listeners about every change', async () => {
    const recents = await RecentBoards.create(memoryRecentsStorage())
    let changes = 0
    const remove = recents.onChange(() => {
      changes += 1
    })
    await recents.note(file('a'))
    await recents.remove(file('a'))
    await recents.clear()
    remove()
    await recents.note(file('b'))
    expect(changes).toBe(3)
  })

  it('lists the newest first', async () => {
    const recents = await RecentBoards.create(memoryRecentsStorage())
    await recents.note(file('a'))
    await recents.note(file('b'))
    expect(names(recents)).toEqual(['b.macpardy', 'a.macpardy'])
  })

  it('moves a file noted again to the top without a duplicate', async () => {
    const recents = await RecentBoards.create(memoryRecentsStorage())
    await recents.note(file('a'))
    await recents.note(file('b'))
    await recents.note(file('a'))
    expect(names(recents)).toEqual(['a.macpardy', 'b.macpardy'])
  })

  it('treats differently spelled paths to one file as the same', async () => {
    const recents = await RecentBoards.create(memoryRecentsStorage())
    await recents.note('/tmp/x/../a.macpardy')
    await recents.note('/tmp/a.macpardy')
    expect(recents.paths).toEqual([path.resolve('/tmp/a.macpardy')])
  })

  it('caps the list at ten', async () => {
    const recents = await RecentBoards.create(memoryRecentsStorage())
    for (let index = 0; index < 12; index++) await recents.note(file(`board${index}`))
    expect(recents.paths).toHaveLength(10)
    expect(names(recents)[0]).toBe('board11.macpardy')
    expect(names(recents).at(-1)).toBe('board2.macpardy')
  })

  it('removes only one entry', async () => {
    const recents = await RecentBoards.create(memoryRecentsStorage())
    for (const name of ['a', 'b', 'c']) await recents.note(file(name))
    await recents.remove(file('b'))
    expect(names(recents)).toEqual(['c.macpardy', 'a.macpardy'])
  })

  it('clears the list and its storage', async () => {
    const storage = memoryRecentsStorage()
    const recents = await RecentBoards.create(storage)
    await recents.note(file('a'))
    await recents.clear()
    expect(recents.paths).toEqual([])
    expect(storage.paths()).toEqual([])
  })

  it('survives being recreated from storage', async () => {
    const storage = memoryRecentsStorage()
    await (await RecentBoards.create(storage)).note(file('a'))
    expect(names(await RecentBoards.create(storage))).toEqual(['a.macpardy'])
  })

  it('tells the OS about noted files and clears', async () => {
    const calls: string[] = []
    const os: OsRecents = {
      add: (p) => calls.push(`add ${path.basename(p)}`),
      clear: () => calls.push('clear'),
    }
    const recents = await RecentBoards.create(memoryRecentsStorage(), { os })
    await recents.note(file('a'))
    await recents.clear()
    expect(calls).toEqual(['add a.macpardy', 'clear'])
  })

  it('logs file names, not full paths', async () => {
    const recents = await RecentBoards.create(memoryRecentsStorage())
    let pending: Promise<void> = Promise.resolve()
    const { messages } = captureLogs(() => {
      pending = recents.note('/Users/someone/Secret Folder/a.macpardy')
    })
    await pending
    expect(messages.join('\n')).toContain('a.macpardy')
    expect(messages.join('\n')).not.toContain('Secret Folder')
  })

  it('keeps the list in a JSON file, reading a corrupt file as empty', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'openpardy-recents-'))
    try {
      const storage = fileRecentsStorage(directory)
      await (await RecentBoards.create(storage)).note(file('a'))
      expect(names(await RecentBoards.create(fileRecentsStorage(directory)))).toEqual([
        'a.macpardy',
      ])
      await writeFile(path.join(directory, 'recent_boards.json'), '{ broken')
      expect((await RecentBoards.create(storage)).paths).toEqual([])
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
