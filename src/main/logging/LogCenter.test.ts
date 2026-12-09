import { describe, expect, it } from 'vitest'
import type { LogEntry } from '../../core/logging/logEntry'
import { testScheduler } from '../../core/util/scheduler'
import type { LogsUpdate } from '../../shared/ipc'
import { LogCenter, LOG_PUSH_DELAY_MS } from './LogCenter'

const line = (message: string): LogEntry => ({ at: 0, level: 'info', category: 'control', message })

const makeCenter = (capacity?: number) => {
  let next = 0
  const scheduler = testScheduler()
  const persisted: string[] = []
  const center = new LogCenter({
    newId: () => `ID-${next++}`,
    scheduler,
    persist: (entries) => persisted.push(...entries.map((entry) => entry.message)),
    ...(capacity === undefined ? {} : { capacity }),
  })
  return { center, scheduler, persisted }
}

describe('LogCenter', () => {
  // Port of LogRingBufferTests.testLogCenterKeepsOnlyItsCapacity.
  it('keeps only its capacity', () => {
    const { center, persisted } = makeCenter(3)
    for (let i = 1; i <= 5; i++) center.submit(line(`line ${i}`))
    expect(center.entries.map((entry) => entry.message)).toEqual(['line 3', 'line 4', 'line 5'])
    expect(persisted).toHaveLength(5)
  })

  it('sends a snapshot, then new lines in batches', () => {
    const { center, scheduler } = makeCenter()
    center.submit(line('before'))
    const updates: LogsUpdate[] = []
    const unsubscribe = center.subscribe((update) => updates.push(update))
    expect(updates).toEqual([
      { type: 'snapshot', lines: [expect.objectContaining({ message: 'before' })] },
    ])

    center.submit(line('a'))
    center.submit(line('b'))
    expect(updates).toHaveLength(1)
    scheduler.advance(LOG_PUSH_DELAY_MS)
    expect(updates[1]).toEqual({
      type: 'append',
      lines: [
        expect.objectContaining({ message: 'a', id: 'ID-1' }),
        expect.objectContaining({ message: 'b' }),
      ],
    })

    unsubscribe()
    center.submit(line('c'))
    expect(scheduler.pendingCount()).toBe(0)
  })

  it('flushes waiting lines to earlier windows when another subscribes', () => {
    const { center } = makeCenter()
    const first: LogsUpdate[] = []
    center.subscribe((update) => first.push(update))
    center.submit(line('waiting'))
    const second: LogsUpdate[] = []
    center.subscribe((update) => second.push(update))
    expect(first.at(-1)).toEqual({
      type: 'append',
      lines: [expect.objectContaining({ message: 'waiting' })],
    })
    expect(second).toEqual([
      { type: 'snapshot', lines: [expect.objectContaining({ message: 'waiting' })] },
    ])
  })
})
