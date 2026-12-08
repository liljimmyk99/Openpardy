import { describe, expect, it } from 'vitest'
import { teamColor } from './teamColors'

describe('teamColor', () => {
  it('maps color names to tokens', () => {
    expect(teamColor('red')).toBe('var(--color-team-red)')
    expect(teamColor('Purple')).toBe('var(--color-team-purple)')
  })

  it('falls back to blue for an unknown name', () => {
    expect(teamColor('teal')).toBe('var(--color-team-blue)')
  })
})
