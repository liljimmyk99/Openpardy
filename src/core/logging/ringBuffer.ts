/**
 * A fixed-size list that drops its oldest items once full (Macpardy `LogRingBuffer`). The live
 * Logs view keeps the newest lines in one.
 */
export class RingBuffer<T> {
  readonly capacity: number
  #storage: T[] = []
  #head = 0

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError(`RingBuffer capacity must be a positive integer, got ${capacity}`)
    }
    this.capacity = capacity
  }

  get count(): number {
    return this.#storage.length
  }

  get isEmpty(): boolean {
    return this.#storage.length === 0
  }

  append(element: T): void {
    if (this.#storage.length < this.capacity) {
      this.#storage.push(element)
      return
    }
    this.#storage[this.#head] = element
    this.#head = (this.#head + 1) % this.capacity
  }

  appendAll(elements: Iterable<T>): void {
    for (const element of elements) this.append(element)
  }

  removeAll(): void {
    this.#storage = []
    this.#head = 0
  }

  /** Every element, oldest first. */
  get elements(): T[] {
    return [...this.#storage.slice(this.#head), ...this.#storage.slice(0, this.#head)]
  }
}
