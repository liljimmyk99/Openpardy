import { describe, expect, it } from 'vitest'
import { dockMenuEntries, type WindowInfo } from './dockMenuEntries'

let nextId = 1
const window = (title: string, overrides: Partial<WindowInfo> = {}): WindowInfo => ({
  id: nextId++,
  title,
  isVisible: true,
  isMinimized: false,
  isFocused: false,
  isPanel: false,
  ...overrides,
})

describe('dockMenuEntries (DockMenuBuilderTests)', () => {
  it('lists visible windows in order', () => {
    const entries = dockMenuEntries([window('Control'), window('Display')])
    expect(entries.map((entry) => entry.title)).toEqual(['Control', 'Display'])
    expect(entries.map((entry) => entry.index)).toEqual([0, 1])
  })

  it('skips untitled windows, panels and hidden windows', () => {
    const entries = dockMenuEntries([
      window(''),
      window('Open', { isPanel: true }),
      window('Hidden', { isVisible: false }),
      window('Logs'),
    ])
    expect(entries.map((entry) => entry.title)).toEqual(['Logs'])
    expect(entries[0]?.index).toBe(3)
  })

  it('keeps minimized windows and marks the focused one', () => {
    const entries = dockMenuEntries([
      window('Control', { isFocused: true }),
      window('Display', { isVisible: false, isMinimized: true }),
    ])
    expect(entries.map((entry) => entry.isFocused)).toEqual([true, false])
    expect(entries.map((entry) => entry.isMinimized)).toEqual([false, true])
  })
})
