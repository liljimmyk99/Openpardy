// Port of Macpardy's LogRingBufferTests (the LogCenter case lives in main/logging/LogCenter.test.ts).
import { describe, expect, it } from 'vitest'
import { RingBuffer } from './ringBuffer'

describe('LogRingBufferTests', () => {
  it('keeps everything under capacity', () => {
    const buffer = new RingBuffer<number>(5)
    buffer.appendAll([1, 2, 3])
    expect(buffer.elements).toEqual([1, 2, 3])
    expect(buffer.count).toBe(3)
  })

  it('evicts oldest first once full', () => {
    const buffer = new RingBuffer<number>(3)
    buffer.appendAll([1, 2, 3, 4, 5, 6, 7])
    expect(buffer.elements).toEqual([5, 6, 7])
    expect(buffer.count).toBe(3)
  })

  it('eviction at exactly capacity wraps', () => {
    const buffer = new RingBuffer<number>(3)
    buffer.appendAll([1, 2, 3])
    expect(buffer.elements).toEqual([1, 2, 3])
    buffer.append(4)
    expect(buffer.elements).toEqual([2, 3, 4])
  })

  it('removeAll resets', () => {
    const buffer = new RingBuffer<number>(2)
    buffer.appendAll([1, 2, 3])
    buffer.removeAll()
    expect(buffer.isEmpty).toBe(true)
    buffer.append(9)
    expect(buffer.elements).toEqual([9])
  })

  it('rejects a capacity of zero', () => {
    expect(() => new RingBuffer<number>(0)).toThrow(RangeError)
  })
})
