import { describe, expect, it } from 'vitest'
import { categoryTitleKey, isAtBottom, isProminent } from './logsWindow.helpers'

describe('logsWindow helpers', () => {
  it('counts the last 24 px as the bottom', () => {
    expect(isAtBottom({ scrollTop: 476, clientHeight: 500, scrollHeight: 1000 })).toBe(true)
    expect(isAtBottom({ scrollTop: 475, clientHeight: 500, scrollHeight: 1000 })).toBe(false)
  })

  it('shows the database category as Storage', () => {
    expect(categoryTitleKey('database')).toBe('logs.category.storage')
    expect(categoryTitleKey('buzzer')).toBe('logs.category.buzzer')
  })

  it('tints only warnings and errors', () => {
    expect(isProminent('warning')).toBe(true)
    expect(isProminent('error')).toBe(true)
    expect(isProminent('notice')).toBe(false)
  })
})
