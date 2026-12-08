// A countdown (Macpardy `GameTimer`), anchor-based: it stores the time left at an anchor
// instant and computes the rest from the injected clock. Only expiry and the start of the
// warning are scheduled; renderers animate the countdown themselves. Logs start, pause,
// resume, reset, added time and expiry, never ticks.

import type { Logger } from '../logging/logger'
import type { SoundSink } from '../sound/soundEffect'
import type { Clock } from '../util/clock'
import type { Cancellable, Scheduler } from '../util/scheduler'

/** The length of the `timer_warning` sound's ticks, which end when the time runs out. */
export const WARNING_SECONDS = 5
const WARNING_MS = WARNING_SECONDS * 1000

/** What a window needs to draw the countdown: remaining = remainingAtAnchorMs − (now − anchorAt). */
export interface GameTimerState {
  readonly startingMs: number
  readonly remainingAtAnchorMs: number
  /** Epoch ms the remaining time was measured at. */
  readonly anchorAt: number
  readonly running: boolean
  readonly expired: boolean
}

export interface GameTimerDeps {
  readonly clock: Clock
  readonly scheduler: Scheduler
  readonly log: Logger
  readonly sound: SoundSink
}

/** "12.3s". */
function format(ms: number): string {
  return `${(Math.round(Math.max(0, ms) / 100) / 10).toFixed(1)}s`
}

export class GameTimer {
  /** Names the timer in log lines, e.g. "Question timer". */
  readonly name: string
  private readonly deps: GameTimerDeps
  private startingMs: number
  private remainingAtAnchorMs: number
  private anchorAt: number
  private running = false
  private expired = false
  private warning = false
  /** Set when added time cut the warning short. Cleared by `reset()`. */
  private warningSpent = false
  private expiryWork: Cancellable | undefined
  private warningWork: Cancellable | undefined
  private readonly listeners = new Set<() => void>()

  constructor(name: string, seconds: number, deps: GameTimerDeps) {
    this.name = name
    this.deps = deps
    this.startingMs = seconds * 1000
    this.remainingAtAnchorMs = this.startingMs
    this.anchorAt = deps.clock.now()
  }

  get isRunning(): boolean {
    return this.running
  }

  /** True while the time has run out. */
  get isExpired(): boolean {
    return this.expired
  }

  get startingSeconds(): number {
    return this.startingMs / 1000
  }

  get remainingSeconds(): number {
    return this.remainingMs() / 1000
  }

  state(): GameTimerState {
    return {
      startingMs: this.startingMs,
      remainingAtAnchorMs: this.remainingAtAnchorMs,
      anchorAt: this.anchorAt,
      running: this.running,
      expired: this.expired,
    }
  }

  /** Called after every change worth redrawing (not every tick). Returns an unsubscribe. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  start(): void {
    if (this.running) return
    const remaining = this.remainingMs()
    this.logEvent(
      `${remaining < this.startingMs ? 'resumed' : 'started'} at ${format(remaining)} of ${format(this.startingMs)}`,
    )
    this.reanchor(remaining)
    this.running = true
    this.scheduleWork()
    this.changed()
  }

  stop(): void {
    if (this.running) this.logEvent(`paused at ${format(this.remainingMs())}`)
    this.halt()
    this.stopWarning()
    this.changed()
  }

  /**
   * Stops the timer and returns it to its starting time. With `seconds`, that starting time
   * changes too (the length set in Settings).
   */
  reset(seconds?: number): void {
    this.stop()
    this.warningSpent = false
    if (seconds !== undefined) this.startingMs = seconds * 1000
    const remaining = this.remainingMs()
    if (remaining !== this.startingMs) {
      this.logEvent(`reset from ${format(remaining)} to ${format(this.startingMs)}`)
    }
    this.reanchor(this.startingMs)
    this.updateExpired()
    this.changed()
  }

  addSeconds(amount: number): void {
    const before = this.remainingMs()
    const wasExpired = before <= 0
    const after = Math.max(0, before + amount * 1000)
    this.reanchor(after)
    this.logEvent(`${amount >= 0 ? '+' : ''}${amount}s: ${format(before)} → ${format(after)}`)
    this.updateExpired()
    if (wasExpired && after > 0) {
      // Time is back after running out: the warning starts over on the way down.
      this.stopWarning()
      this.warningSpent = false
    } else if (this.warning) {
      // Extra time during the warning cuts it short for this clue; it isn't replayed.
      this.warningSpent = true
      this.stopWarning()
    }
    if (this.running) {
      if (after <= 0) this.expire()
      else this.scheduleWork()
    }
    this.changed()
  }

  // MARK: - Private

  private remainingMs(): number {
    if (!this.running) return this.remainingAtAnchorMs
    return Math.max(0, this.remainingAtAnchorMs - (this.deps.clock.now() - this.anchorAt))
  }

  private reanchor(remainingMs: number): void {
    this.remainingAtAnchorMs = remainingMs
    this.anchorAt = this.deps.clock.now()
  }

  private cancelWork(): void {
    this.expiryWork?.cancel()
    this.warningWork?.cancel()
    this.expiryWork = undefined
    this.warningWork = undefined
  }

  /** Schedules expiry and, if it hasn't played, the warning, from the current anchor. */
  private scheduleWork(): void {
    this.cancelWork()
    const remaining = this.remainingMs()
    this.expiryWork = this.deps.scheduler.schedule(remaining, () => {
      this.expire()
      this.changed()
    })
    if (remaining > WARNING_MS) {
      this.warningWork = this.deps.scheduler.schedule(remaining - WARNING_MS, () => {
        this.updateWarning()
      })
    } else {
      this.updateWarning()
    }
  }

  private expire(): void {
    this.reanchor(0)
    this.logEvent('expired')
    this.updateExpired()
    // Let the warning's closing tone finish.
    this.halt()
  }

  private halt(): void {
    this.cancelWork()
    if (this.running) this.reanchor(this.remainingMs())
    this.running = false
  }

  private updateExpired(): void {
    this.expired = this.remainingMs() <= 0
  }

  /** Starts the ticking once the last seconds begin, timed so it ends as the clock hits zero. */
  private updateWarning(): void {
    const remaining = this.remainingMs()
    if (
      this.warning ||
      this.warningSpent ||
      !this.running ||
      this.startingMs <= WARNING_MS ||
      remaining <= 0 ||
      remaining > WARNING_MS
    ) {
      return
    }
    this.warning = true
    this.deps.sound.play('timer_warning', (WARNING_MS - remaining) / 1000)
  }

  private stopWarning(): void {
    if (!this.warning) return
    this.warning = false
    this.deps.sound.stop('timer_warning')
  }

  private logEvent(event: string): void {
    this.deps.log.state(`${this.name} ${event}`)
  }

  private changed(): void {
    for (const listener of this.listeners) listener()
  }
}
