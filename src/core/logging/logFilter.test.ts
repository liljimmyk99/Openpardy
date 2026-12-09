// Port of Macpardy's LogFilterTests.
import { describe, expect, it } from 'vitest'
import { applyFilter, DEFAULT_LOG_FILTER, teamNames, type LogFilter } from './logFilter'
import type { LogEntry } from './logEntry'

const entries: LogEntry[] = [
  {
    at: 0,
    level: 'debug',
    category: 'buzzer',
    message: 'TCP connection from 192.168.1.23',
    remote: '192.168.1.23',
  },
  {
    at: 1,
    level: 'info',
    category: 'buzzer',
    message: 'Claim accepted',
    team: 'Red',
    remote: '192.168.1.23',
  },
  {
    at: 2,
    level: 'warning',
    category: 'buzzer',
    message: 'Disconnected Blue',
    team: 'Blue',
    remote: '192.168.1.40',
  },
  { at: 3, level: 'info', category: 'database', message: 'Saved boards' },
  {
    at: 4,
    level: 'warning',
    category: 'network',
    message: 'Network changed: Wi-Fi (en0) → unavailable',
  },
]

const messages = (filter: LogFilter): string[] =>
  applyFilter(filter, entries).map((entry) => entry.message)

describe('LogFilterTests', () => {
  it('defaults to all categories at info and above', () => {
    expect(DEFAULT_LOG_FILTER.category).toBeUndefined()
    expect(messages(DEFAULT_LOG_FILTER)).toEqual([
      'Claim accepted',
      'Disconnected Blue',
      'Saved boards',
      'Network changed: Wi-Fi (en0) → unavailable',
    ])
  })

  it('all categories and minimum level', () => {
    expect(messages({ ...DEFAULT_LOG_FILTER, minimumLevel: 'warning' })).toHaveLength(2)
    expect(messages({ ...DEFAULT_LOG_FILTER, minimumLevel: 'debug' })).toHaveLength(5)
    expect(messages({ ...DEFAULT_LOG_FILTER, category: 'database' })).toEqual(['Saved boards'])
  })

  it('team filter', () => {
    expect(messages({ ...DEFAULT_LOG_FILTER, minimumLevel: 'debug', teamName: 'Red' })).toEqual([
      'Claim accepted',
    ])
  })

  it('search matches message, team and address', () => {
    const search = (searchText: string): LogEntry[] =>
      applyFilter({ ...DEFAULT_LOG_FILTER, minimumLevel: 'debug', searchText }, entries)
    expect(search('wi-fi')).toHaveLength(1)
    expect(search('blue').map((entry) => entry.team)).toEqual(['Blue'])
    expect(search('192.168.1.40')).toHaveLength(1)
    expect(search('   ')).toHaveLength(5)
  })

  it('search ignores accents', () => {
    const accented: LogEntry = {
      at: 0,
      level: 'info',
      category: 'buzzer',
      message: 'x',
      team: 'Café',
    }
    expect(applyFilter({ ...DEFAULT_LOG_FILTER, searchText: 'cafe' }, [accented])).toHaveLength(1)
  })

  it('team names are unique and sorted', () => {
    expect(teamNames([...entries, ...entries])).toEqual(['Blue', 'Red'])
  })
})
