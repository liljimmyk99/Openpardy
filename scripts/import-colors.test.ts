import { describe, expect, it } from 'vitest'
import {
  BEGIN_MARKER,
  END_MARKER,
  colorSetHex,
  generatedBlock,
  replaceBlock,
  variableName,
} from './import-colors'

const set = (red: string, green: string, blue: string, alpha = '1.000') => ({
  colors: [{ color: { components: { red, green, blue, alpha } } }],
})

describe('import-colors', () => {
  it('names variables in kebab case', () => {
    expect(variableName('BoardBlue')).toBe('--color-board-blue')
    expect(variableName('TeamRed')).toBe('--color-team-red')
  })

  it('reads float, integer and hex components', () => {
    expect(colorSetHex(set('0.880', '0.750', '0.220'))).toBe('#e0bf38')
    expect(colorSetHex(set('10', '31', '97'))).toBe('#0a1f61')
    expect(colorSetHex(set('0x0A', '0x1F', '0x61'))).toBe('#0a1f61')
    expect(colorSetHex(set('1.000', '1.000', '1.000', '0.500'))).toBe('#ffffff80')
  })

  it('replaces only the generated block', () => {
    const block = generatedBlock([['Gold', '#e0bf38']])
    const css = `a {}\n${BEGIN_MARKER}\nold\n${END_MARKER}\nb {}\n`
    expect(replaceBlock(css, block)).toBe(`a {}\n${block}\nb {}\n`)
    expect(replaceBlock('a {}\n', block)).toBe(`a {}\n\n${block}\n`)
  })
})
