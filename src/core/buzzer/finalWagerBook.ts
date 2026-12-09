// Final wagers typed on phones (BuzzerCore `FinalWagerBook`). Only the first submission
// counts; after that only the host can edit.

/** What a phone shows on its wager screen. */
export interface WagerInfo {
  /** False for teams that can't win points (score of zero or less). */
  readonly eligible: boolean
  readonly max: number
  /** The locked-in wager, if one was submitted or entered by the host. */
  readonly wager?: number
}

export interface WagerSubmission {
  readonly teamId: string
  readonly amount: number
}

export type WagerRejectReason = 'notOpen' | 'notEligible' | 'locked' | 'negative' | 'overMax'

export type WagerSubmitResult =
  | { readonly kind: 'accepted'; readonly amount: number }
  | { readonly kind: 'rejected'; readonly reason: WagerRejectReason }

export class FinalWagerBook {
  /** Max wager per team (its score). Undefined while wagering is closed. */
  #limits: ReadonlyMap<string, number> | undefined
  #wagers = new Map<string, number>()

  get isOpen(): boolean {
    return this.#limits !== undefined
  }

  open(limits: Readonly<Record<string, number>>, wagers: Readonly<Record<string, number>>): void {
    const map = new Map(Object.entries(limits))
    this.#limits = map
    this.#wagers = new Map(Object.entries(wagers).filter(([teamId]) => (map.get(teamId) ?? 0) > 0))
  }

  close(): void {
    this.#limits = undefined
    this.#wagers = new Map()
  }

  /** Stores a wager the host entered, clamped to the team's limit. Undefined if it can't wager. */
  hostSet(teamId: string, amount: number): number | undefined {
    const max = this.#limits?.get(teamId)
    if (max === undefined || max <= 0) return undefined
    const clamped = Math.min(Math.max(0, amount), max)
    this.#wagers.set(teamId, clamped)
    return clamped
  }

  /** Forgets a team's wager (the host cleared it), so it defaults to all-in. */
  hostClear(teamId: string): void {
    this.#wagers.delete(teamId)
  }

  submit(teamId: string, amount: number): WagerSubmitResult {
    const limits = this.#limits
    if (limits === undefined) return { kind: 'rejected', reason: 'notOpen' }
    const max = limits.get(teamId)
    if (max === undefined || max <= 0) return { kind: 'rejected', reason: 'notEligible' }
    if (this.#wagers.has(teamId)) return { kind: 'rejected', reason: 'locked' }
    if (amount < 0) return { kind: 'rejected', reason: 'negative' }
    if (amount > max) return { kind: 'rejected', reason: 'overMax' }
    this.#wagers.set(teamId, amount)
    return { kind: 'accepted', amount }
  }

  info(teamId: string): WagerInfo | undefined {
    if (this.#limits === undefined) return undefined
    const max = this.#limits.get(teamId) ?? 0
    const wager = this.#wagers.get(teamId)
    return { eligible: max > 0, max: Math.max(0, max), ...(wager === undefined ? {} : { wager }) }
  }
}
