import { describe, expect, it } from 'vitest'
import { SerialQueue } from './SerialQueue'

describe('SerialQueue', () => {
  it('runs jobs one at a time in order', async () => {
    const queue = new SerialQueue()
    const events: string[] = []
    const job = (name: string, delay: number) => () =>
      new Promise<string>((resolve) => {
        events.push(`start ${name}`)
        setTimeout(() => {
          events.push(`end ${name}`)
          resolve(name)
        }, delay)
      })
    const results = await Promise.all([queue.run(job('a', 20)), queue.run(job('b', 1))])
    expect(results).toEqual(['a', 'b'])
    expect(events).toEqual(['start a', 'end a', 'start b', 'end b'])
  })

  it('keeps going after a failed job', async () => {
    const queue = new SerialQueue()
    const failed = queue.run(() => Promise.reject(new Error('boom')))
    await expect(failed).rejects.toThrow('boom')
    await expect(queue.run(() => Promise.resolve(1))).resolves.toBe(1)
  })
})
