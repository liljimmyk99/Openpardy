/**
 * Runs async work one job at a time, in the order it was queued: the TypeScript stand-in for a
 * Swift actor (PORTING.md §3.3). A job that fails doesn't stop the ones after it.
 */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve()

  run<T>(job: () => Promise<T>): Promise<T> {
    const result = this.tail.then(job, job)
    this.tail = result.catch(() => undefined)
    return result
  }
}
