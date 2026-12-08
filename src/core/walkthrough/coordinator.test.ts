import { describe, expect, it } from 'vitest'
import { createLogger, discardLogs } from '../logging/logger'
import { fixedClock } from '../util/clock'
import { WalkthroughCoordinator } from './coordinator'

function setup(available = true) {
  let seen = false
  let isAvailable = available
  const coordinator = new WalkthroughCoordinator(
    { seen: () => seen, markSeen: () => (seen = true) },
    () => isAvailable,
    createLogger('control', { clock: fixedClock(0), sink: discardLogs }),
  )
  return {
    coordinator,
    seen: () => seen,
    setAvailable: (value: boolean) => (isAvailable = value),
  }
}

describe('WalkthroughCoordinator (WalkthroughTests)', () => {
  it('presents on first run once, then stays closed', () => {
    const { coordinator, seen } = setup()
    expect(seen()).toBe(false)
    coordinator.presentIfFirstRun()
    expect(coordinator.isPresented).toBe(true)
    coordinator.finish()
    expect(coordinator.isPresented).toBe(false)
    expect(seen()).toBe(true)
    coordinator.presentIfFirstRun()
    expect(coordinator.isPresented).toBe(false)
  })

  it('opens on request even after it was seen, but not when unavailable', () => {
    const { coordinator, setAvailable } = setup(false)
    coordinator.finish()
    coordinator.request()
    expect(coordinator.isPresented).toBe(false)
    setAvailable(true)
    coordinator.request()
    expect(coordinator.isPresented).toBe(true)
  })

  it('notifies listeners on change', () => {
    const { coordinator } = setup()
    let calls = 0
    coordinator.onChange(() => calls++)
    coordinator.request()
    coordinator.request()
    coordinator.finish()
    expect(calls).toBe(2)
  })
})
