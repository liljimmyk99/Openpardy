import { describe, expect, it } from 'vitest'
import { routeFromHash } from './routing'

describe('routeFromHash', () => {
  it('reads the control and display routes', () => {
    expect(routeFromHash('#/control')).toBe('control')
    expect(routeFromHash('#control')).toBe('control')
    expect(routeFromHash('#/display')).toBe('display')
    expect(routeFromHash('#/settings')).toBe('settings')
  })

  it('ignores sub-paths and queries', () => {
    expect(routeFromHash('#/control/anything')).toBe('control')
    expect(routeFromHash('#/control?x=1')).toBe('control')
  })

  it('returns undefined for unknown or empty routes', () => {
    expect(routeFromHash('')).toBeUndefined()
    expect(routeFromHash('#/')).toBeUndefined()
    expect(routeFromHash('#/nope')).toBeUndefined()
  })
})
