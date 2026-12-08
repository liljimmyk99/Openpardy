// Writes the auto-save after game actions (Macpardy `GameState.triggerSave`): each snapshot the
// store hands over replaces the pending one, and only the last one in a 300 ms burst is saved.
// `GameHost` connects it to the running `GameStore` (#4).

import type { GameSnapshot } from '../../core/model/snapshot'
import type { Cancellable, Scheduler } from '../../core/util/scheduler'
import { AppLogger } from '../logging/AppLogger'

export const AUTO_SAVE_DEBOUNCE_MS = 300

export interface SnapshotSink {
  save(snapshot: GameSnapshot): Promise<void>
}

/** Something that hands out snapshots to save, like `GameStore.onSave`. */
export type SnapshotSource = (listener: (snapshot: GameSnapshot) => void) => () => void

export class AutoSaver {
  private pending: Cancellable | undefined
  private readonly unsubscribe: () => void

  constructor(
    source: SnapshotSource,
    private readonly store: SnapshotSink,
    private readonly scheduler: Scheduler,
  ) {
    this.unsubscribe = source((snapshot) => {
      this.schedule(snapshot)
    })
  }

  private schedule(snapshot: GameSnapshot): void {
    this.pending?.cancel()
    this.pending = this.scheduler.schedule(AUTO_SAVE_DEBOUNCE_MS, () => {
      this.pending = undefined
      this.store.save(snapshot).catch((error: unknown) => {
        AppLogger.database.error(
          `Auto-save failed: ${error instanceof Error ? error.message : String(error)}`,
        )
      })
    })
  }

  /** Drops a save that hasn't been written yet (Complete Game clears the save instead). */
  cancelPending(): void {
    this.pending?.cancel()
    this.pending = undefined
  }

  /** Stops listening and drops a save that hasn't been written yet. */
  dispose(): void {
    this.pending?.cancel()
    this.pending = undefined
    this.unsubscribe()
  }
}
