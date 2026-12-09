// Sliding-window attempt counter with a lockout, keyed by remote address (BuzzerCore
// `AttemptRateLimiter`). The caller passes the time so it can be tested.

export class AttemptRateLimiter {
  readonly #attempts = new Map<string, number[]>()
  readonly #lockedUntil = new Map<string, number>()

  constructor(
    readonly maxAttempts: number,
    readonly windowMs: number,
    readonly lockoutMs: number,
  ) {}

  /** Whether `key` is locked out at `now` (epoch ms). */
  isBlocked(key: string, now: number): boolean {
    const until = this.#lockedUntil.get(key)
    return until !== undefined && now < until
  }

  /** Records an attempt. Returns true if the key is (now) rate limited. */
  record(key: string, now: number): boolean {
    if (this.isBlocked(key, now)) return true
    this.#lockedUntil.delete(key)
    const recent = (this.#attempts.get(key) ?? []).filter((at) => now - at < this.windowMs)
    recent.push(now)
    this.#attempts.set(key, recent)
    if (recent.length > this.maxAttempts) {
      this.#lockedUntil.set(key, now + this.lockoutMs)
      this.#attempts.delete(key)
      return true
    }
    return false
  }

  /** Forgets expired entries so the maps don't grow without bound. */
  prune(now: number): void {
    for (const [key, until] of this.#lockedUntil) {
      if (now >= until) this.#lockedUntil.delete(key)
    }
    for (const [key, dates] of this.#attempts) {
      const recent = dates.filter((at) => now - at < this.windowMs)
      if (recent.length === 0) this.#attempts.delete(key)
      else this.#attempts.set(key, recent)
    }
  }
}
