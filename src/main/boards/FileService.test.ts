import { describe, expect, it } from 'vitest'
import { sampleBoard } from '../../core/model/fixtures'
import { sequentialIds } from '../../core/util/ids'
import { isZip, readGame } from './BoardPackage'
import {
  defaultFilename,
  defaultJsonFilename,
  encodeBoardsForPath,
  pathForFormat,
  suggestedSaveName,
} from './FileService'

describe('FileService', () => {
  it('names packages with the Openpardy extension', () => {
    expect(defaultFilename('My Game')).toBe('My-Game.openpardy')
    expect(defaultFilename(' a/b\\c.d ')).toBe('a-b-c-d.openpardy')
    expect(defaultFilename('  ')).toBe('openpardy-game.openpardy')
    expect(defaultJsonFilename('My Game')).toBe('My-Game.json')
  })

  it('writes JSON for .json paths and a package otherwise', () => {
    const boards = [sampleBoard(sequentialIds())]
    const json = encodeBoardsForPath('/x/game.JSON', boards, 'T')
    expect(isZip(json)).toBe(false)
    const packaged = encodeBoardsForPath('/x/game.macpardy', boards, 'T')
    expect(isZip(packaged)).toBe(true)
    expect(readGame(json)).toEqual(readGame(packaged))
  })
})

describe('save names', () => {
  it('suggests a name in the save format', () => {
    expect(suggestedSaveName('My Game', 'package', undefined)).toBe('My-Game.openpardy')
    expect(suggestedSaveName('My Game', 'json', undefined)).toBe('My-Game.json')
    expect(suggestedSaveName('X', 'json', 'Classic Game 1 copy.json')).toBe(
      'Classic Game 1 copy.json',
    )
    expect(suggestedSaveName('X', 'package', 'Classic Game 1 copy.json')).toBe(
      'Classic Game 1 copy.openpardy',
    )
  })

  it('adds the extension the format needs', () => {
    expect(pathForFormat('/tmp/a.json', 'json')).toBe('/tmp/a.json')
    expect(pathForFormat('/tmp/a', 'json')).toBe('/tmp/a.json')
    expect(pathForFormat('/tmp/a.macpardy', 'package')).toBe('/tmp/a.macpardy')
    expect(pathForFormat('/tmp/a.json', 'package')).toBe('/tmp/a.json.openpardy')
  })
})
