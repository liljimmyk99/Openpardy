import { describe, expect, it } from 'vitest'
import { makeStore } from '../../core/game/testing'
import type { GameSnapshot } from '../../core/model/snapshot'
import { AUTO_SAVE_DEBOUNCE_MS, AutoSaver } from './AutoSaver'

function setup() {
  const { store, deps } = makeStore({ phase: 'board' })
  const saved: GameSnapshot[] = []
  const saver = new AutoSaver(
    (listener) => store.onSave(listener),
    {
      save: (snapshot) => {
        saved.push(snapshot)
        return Promise.resolve()
      },
    },
    deps.scheduler,
  )
  return { store, deps, saved, saver }
}

describe('AutoSaver', () => {
  it('saves the last snapshot of a burst once, 300 ms after it', () => {
    const { deps, saved, store } = setup()
    const listeners: ((s: GameSnapshot) => void)[] = []
    // Drive saves straight from snapshots so the test doesn't depend on which intents save.
    const saver = new AutoSaver(
      (listener) => {
        listeners.push(listener)
        return () => undefined
      },
      {
        save: (snapshot) => {
          saved.push(snapshot)
          return Promise.resolve()
        },
      },
      deps.scheduler,
    )
    const first = store.makeSnapshot()
    const second = { ...first, phase: 'question' as const }
    for (const listener of listeners) listener(first)
    deps.scheduler.advance(AUTO_SAVE_DEBOUNCE_MS - 1)
    for (const listener of listeners) listener(second)
    deps.scheduler.advance(AUTO_SAVE_DEBOUNCE_MS - 1)
    expect(saved).toEqual([])
    deps.scheduler.advance(1)
    expect(saved).toEqual([second])
    saver.dispose()
  })

  it('writes one save for a burst of game actions, with the latest state', () => {
    const { deps, saved, store } = setup()
    const teamId = store.makeSnapshot().game.teams[0]?.id ?? ''
    store.adjustScore(teamId, 200)
    store.adjustScore(teamId, 400)
    deps.scheduler.advance(AUTO_SAVE_DEBOUNCE_MS)
    expect(saved).toHaveLength(1)
    expect(saved[0]?.game.teams[0]?.score).toBe(600)
  })

  it('drops a pending save when disposed', () => {
    const listeners: ((s: GameSnapshot) => void)[] = []
    const { deps, saved, store } = setup()
    const saver = new AutoSaver(
      (listener) => {
        listeners.push(listener)
        return () => undefined
      },
      {
        save: (snapshot) => {
          saved.push(snapshot)
          return Promise.resolve()
        },
      },
      deps.scheduler,
    )
    for (const listener of listeners) listener(store.makeSnapshot())
    saver.dispose()
    deps.scheduler.advance(AUTO_SAVE_DEBOUNCE_MS)
    expect(saved).toEqual([])
  })
})
