import { describe, expect, it } from 'vitest'
import { boardPathFromArgv, isOpenableBoardPath } from './openableBoard'

describe('isOpenableBoardPath', () => {
  it('accepts board, JSON, zip and CSV files in any case', () => {
    for (const name of ['a.openpardy', 'b.MACPARDY', 'c.json', 'd.zip', 'e.csv']) {
      expect(isOpenableBoardPath(`/boards/${name}`), name).toBe(true)
    }
    expect(isOpenableBoardPath('C:\\Users\\host\\Trivia Night.openpardy')).toBe(true)
  })

  it('rejects other files, folders and dotfiles', () => {
    expect(isOpenableBoardPath('/boards/notes.txt')).toBe(false)
    expect(isOpenableBoardPath('/boards/folder')).toBe(false)
    expect(isOpenableBoardPath('/boards/.json')).toBe(false)
  })
})

describe('boardPathFromArgv', () => {
  it('finds the board after the executable', () => {
    expect(boardPathFromArgv(['C:\\Openpardy.exe', 'C:\\boards\\Night.openpardy'])).toBe(
      'C:\\boards\\Night.openpardy',
    )
  })

  it('skips flags and the dev app folder', () => {
    expect(
      boardPathFromArgv(['/usr/bin/electron', '.', '--no-sandbox', '/home/me/game.json']),
    ).toBe('/home/me/game.json')
    expect(boardPathFromArgv(['/usr/bin/electron', '.', '--inspect=9229'])).toBeUndefined()
  })

  it('ignores the executable itself', () => {
    expect(boardPathFromArgv(['/opt/odd.zip'])).toBeUndefined()
  })
})
