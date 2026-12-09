import { describe, expect, it } from 'vitest'
import { accelerator, formatShortcut, formatShortcutKeys } from './formatter'

describe('formatShortcutKeys (ShortcutFormatterTests)', () => {
  it('orders modifiers control, option, shift, command on macOS', () => {
    expect(formatShortcutKeys('a', ['command', 'shift', 'option', 'control'], true)).toBe('⌃⌥⇧⌘A')
    expect(formatShortcutKeys('f', ['command', 'control'], true)).toBe('⌃⌘F')
    expect(formatShortcutKeys('b', ['shift', 'command'], true)).toBe('⇧⌘B')
  })

  it('uses symbols for arrows and minus', () => {
    expect(formatShortcutKeys('left', ['command'], true)).toBe('⌘←')
    expect(formatShortcutKeys('right', ['command'], true)).toBe('⌘→')
    expect(formatShortcutKeys('up', ['command'], true)).toBe('⌘↑')
    expect(formatShortcutKeys('down', ['command'], true)).toBe('⌘↓')
    expect(formatShortcutKeys('-', ['command'], true)).toBe('⌘−')
    expect(formatShortcutKeys('+', ['command'], true)).toBe('⌘+')
  })

  it('draws special keys', () => {
    expect(formatShortcutKeys('escape', [], true)).toBe('⎋')
    expect(formatShortcutKeys('return', [], true)).toBe('↩')
    expect(formatShortcutKeys('delete', ['command'], true)).toBe('⌘⌫')
    expect(formatShortcutKeys('tab', ['shift'], true)).toBe('⇧⇥')
    expect(formatShortcutKeys(',', ['command'], true)).toBe('⌘,')
  })

  it('writes Ctrl+ text on Windows and Linux', () => {
    expect(formatShortcut('buzzers', false)).toBe('Ctrl+Shift+B')
    expect(formatShortcut('showLogs', false)).toBe('Ctrl+Alt+L')
    expect(formatShortcut('nextRound', false)).toBe('Ctrl+→')
    expect(formatShortcut('timerMinus5', false)).toBe('Ctrl+-')
    expect(formatShortcut('fullScreen', false)).toBe('F11')
    expect(formatShortcut('fullScreen', true)).toBe('⌃⌘F')
  })
})

describe('accelerator', () => {
  it('builds Electron accelerators with ⌘ on macOS', () => {
    expect(accelerator('buzzers', true)).toBe('Cmd+Shift+B')
    expect(accelerator('nextRound', true)).toBe('Cmd+Right')
    expect(accelerator('timerPlus5', true)).toBe('Cmd+Plus')
    expect(accelerator('timerMinus5', true)).toBe('Cmd+-')
    expect(accelerator('showLogs', true)).toBe('Cmd+Alt+L')
    expect(accelerator('fullScreen', true)).toBe('Cmd+Ctrl+F')
  })

  it('uses Ctrl on Windows and Linux, and F11 for full screen', () => {
    expect(accelerator('buzzers', false)).toBe('Ctrl+Shift+B')
    expect(accelerator('resetTimer', false)).toBe('Ctrl+Left')
    expect(accelerator('showLogs', false)).toBe('Ctrl+Alt+L')
    expect(accelerator('fullScreen', false)).toBe('F11')
  })
})
