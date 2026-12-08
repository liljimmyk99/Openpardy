/**
 * When the walkthrough shows (Macpardy `WalkthroughCoordinator`): once on first launch, again on
 * request from the launch screen or Help menu, and never over a running game.
 */
import type { Logger } from '../logging/logger'

export interface WalkthroughSeenStore {
  seen(): boolean
  markSeen(): void
}

export class WalkthroughCoordinator {
  #presented = false
  readonly #listeners = new Set<() => void>()

  constructor(
    private readonly store: WalkthroughSeenStore,
    /** False while a game is selected; the app sets it. */
    private readonly isAvailable: () => boolean,
    private readonly log: Logger,
  ) {}

  get isPresented(): boolean {
    return this.#presented
  }

  onChange(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  /** Shows the walkthrough if it has never been finished or skipped. */
  presentIfFirstRun(): void {
    if (this.store.seen() || !this.isAvailable()) return
    this.#set(true, 'first run')
  }

  /** Shows it on request, even after it was seen, unless a game is running. */
  request(): void {
    if (!this.isAvailable()) {
      this.log.debug('app: walkthrough request ignored (game running)')
      return
    }
    this.#set(true, 'requested')
  }

  /** Closes it and remembers it was seen. */
  finish(): void {
    this.store.markSeen()
    this.#set(false, 'finished')
  }

  #set(presented: boolean, reason: string): void {
    if (this.#presented === presented) return
    this.log.change('Walkthrough.isPresented', this.#presented, presented, { reason })
    this.#presented = presented
    for (const listener of this.#listeners) listener()
  }
}
