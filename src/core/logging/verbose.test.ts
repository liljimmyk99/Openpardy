// Port of the core cases of Macpardy's VerboseLoggingTests (the UI ones move with the renderer).
import { describe as group, expect, it } from 'vitest'
import { fixedClock } from '../util/clock'
import { captureLogs } from './captureLogs'
import { createLogger, discardLogs } from './logger'
import { describe, lengthOf, logLabel } from './verbose'

const control = createLogger('control', { clock: fixedClock(), sink: discardLogs })
const buzzer = createLogger('buzzer', { clock: fixedClock(), sink: discardLogs })

group('VerboseLoggingTests', () => {
  it('change logs old and new with a reason', () => {
    const log = captureLogs(() => {
      control.change('GameState.phase', logLabel('board'), logLabel('question'), { reason: 'tile' })
    })
    const entry = log.entries[0]
    expect(entry?.message).toBe('state: GameState.phase: board → question (tile)')
    expect(entry?.level).toBe('debug')
    expect(entry?.category).toBe('control')
  })

  it('change skips a value that did not change', () => {
    const log = captureLogs(() => {
      control.change('Score', 400, 400)
      control.change('Tile', { column: 1, row: 2 }, { column: 1, row: 2 })
      control.change('Team', null, undefined)
    })
    expect(log.entries).toEqual([])
  })

  it('optionals and strings are described', () => {
    expect(describe(null)).toBe('none')
    expect(describe(undefined)).toBe('none')
    expect(describe(5)).toBe('5')
    expect(describe('Blue')).toBe("'Blue'")
    expect(describe(logLabel('dailyDouble'))).toBe('dailyDouble')
  })

  it('prefix helpers tag their lines', () => {
    const log = captureLogs(() => {
      control.tap('Control › Timer › Pause')
      control.menu('Game › Reveal answer')
      control.shortcut('⌘R', 'Game › Reveal answer')
      control.nav("sheet 'New game' presented")
      control.app('launch')
      buzzer.phone('buzz', { team: 'Blue', remote: '10.0.0.2' })
    })
    expect(log.messages).toEqual([
      'tap: Control › Timer › Pause',
      'menu: Game › Reveal answer',
      'shortcut: ⌘R Game › Reveal answer',
      "nav: sheet 'New game' presented",
      'app: launch',
      'phone: buzz',
    ])
    expect(log.entries.every((entry) => entry.level === 'debug')).toBe(true)
    expect(log.entries.at(-1)?.team).toBe('Blue')
    expect(log.entries.at(-1)?.remote).toBe('10.0.0.2')
  })

  it('length of typed text, never the text', () => {
    expect(lengthOf('What is the Nile?')).toBe('length 17')
  })
})

group('captureLogs', () => {
  it('collects only what was logged inside it, innermost capture first', () => {
    control.state('before')
    let inner: readonly string[] = []
    const outer = captureLogs(() => {
      control.state('outer')
      inner = captureLogs(() => {
        control.state('inner')
      }).messages
    })
    control.state('after')
    expect(outer.messages).toEqual(['state: outer'])
    expect(inner).toEqual(['state: inner'])
  })

  it('still hands entries to the sink', () => {
    const seen: string[] = []
    const logger = createLogger('display', {
      clock: fixedClock(7),
      sink: (entry) => seen.push(`${entry.category}@${entry.at} ${entry.message}`),
    })
    logger.info('hello')
    expect(seen).toEqual(['display@7 hello'])
  })
})
