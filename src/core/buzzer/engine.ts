// The state machine behind the buzzers (BuzzerCore `BuzzerEngine`): disabled, armed, window
// open and answering. No networking or timers: the room feeds it buzzes, closes the tie
// window and reads back what each phone should show.

import type { RandomInt } from '../util/random'
import { tieWinner, type Buzz } from './tieResolver'

/** What a phone's buzzer button shows. */
export type BuzzerPhoneState =
  /** Disabled; pressing shows "too early". */
  | 'waiting'
  /** Disabled and can't be pressed at all (Daily Double). */
  | 'unavailable'
  | 'armed'
  | 'pressed'
  | 'first'
  | 'lockedOut'
  | 'tooEarly'

/** How the host wants the buzzers set up for the current screen. */
export type BuzzerMode =
  /** Board and other screens: not armed, but pressing is answered with "too early". */
  | 'disabled'
  /** Daily Double: not armed, and the button can't be pressed. */
  | 'unavailable'
  /** A normal clue is up. */
  | 'armed'

export type BuzzerEnginePhase =
  | { readonly kind: 'disabled'; readonly pressable: boolean }
  | { readonly kind: 'armed' }
  | { readonly kind: 'windowOpen' }
  | { readonly kind: 'answering'; readonly teamId: string }

export type BuzzOutcome = 'tooEarly' | 'ignored' | 'windowStarted' | 'addedToWindow'

export class BuzzerEngine {
  #phase: BuzzerEnginePhase = { kind: 'disabled', pressable: true }
  #window: Buzz[] = []
  #lockedOut = new Set<string>()

  get phase(): BuzzerEnginePhase {
    return this.#phase
  }

  get window(): readonly Buzz[] {
    return this.#window
  }

  get lockedOut(): ReadonlySet<string> {
    return this.#lockedOut
  }

  /** The team answering, once a buzz has been resolved. */
  get firstBuzzTeamId(): string | undefined {
    return this.#phase.kind === 'answering' ? this.#phase.teamId : undefined
  }

  /** Applies a mode for a new screen. Lockouts never outlive a mode change. */
  apply(mode: BuzzerMode): void {
    this.#lockedOut = new Set()
    this.#window = []
    switch (mode) {
      case 'disabled':
        this.#phase = { kind: 'disabled', pressable: true }
        break
      case 'unavailable':
        this.#phase = { kind: 'disabled', pressable: false }
        break
      case 'armed':
        this.#phase = { kind: 'armed' }
        break
    }
  }

  /**
   * The team answered wrong: it is locked out for the clue and everyone else can buzz again.
   * Stays disabled if no other team is left to buzz.
   */
  markWrong(teamId: string, eligibleTeamIds: ReadonlySet<string>): void {
    const phase = this.#phase
    if (phase.kind === 'disabled') return
    this.#lockedOut.add(teamId)
    this.#window = this.#window.filter((buzz) => buzz.teamId !== teamId)
    if (phase.kind === 'answering' && phase.teamId !== teamId) return
    if (phase.kind === 'windowOpen' && this.#window.length > 0) return
    const anyoneLeft = [...eligibleTeamIds].some((id) => !this.#lockedOut.has(id))
    this.#phase = anyoneLeft ? { kind: 'armed' } : { kind: 'disabled', pressable: true }
  }

  /** The clue was answered correctly; the buzzers stop. */
  markCorrect(): void {
    if (this.#phase.kind === 'disabled' && !this.#phase.pressable) return
    this.#window = []
    this.#phase = { kind: 'disabled', pressable: true }
  }

  buzz(buzz: Buzz): BuzzOutcome {
    const phase = this.#phase
    switch (phase.kind) {
      case 'disabled':
        return phase.pressable ? 'tooEarly' : 'ignored'
      case 'answering':
        return 'ignored'
      case 'armed':
        if (this.#lockedOut.has(buzz.teamId)) return 'ignored'
        this.#window = [buzz]
        this.#phase = { kind: 'windowOpen' }
        return 'windowStarted'
      case 'windowOpen':
        if (this.#lockedOut.has(buzz.teamId)) return 'ignored'
        if (this.#window.some((held) => held.teamId === buzz.teamId)) return 'ignored'
        this.#window.push(buzz)
        return 'addedToWindow'
    }
  }

  /** Ends the tie window and returns the winner, who is now answering. */
  closeWindow(randomIndex: RandomInt): Buzz | undefined {
    if (this.#phase.kind !== 'windowOpen') return undefined
    const buzzes = this.#window
    this.#window = []
    const winner = tieWinner(buzzes, randomIndex)
    this.#phase = winner ? { kind: 'answering', teamId: winner.teamId } : { kind: 'armed' }
    return winner
  }

  phoneState(teamId: string): BuzzerPhoneState {
    const phase = this.#phase
    switch (phase.kind) {
      case 'disabled':
        return phase.pressable ? 'waiting' : 'unavailable'
      case 'armed':
        return this.#lockedOut.has(teamId) ? 'lockedOut' : 'armed'
      case 'windowOpen':
        if (this.#lockedOut.has(teamId)) return 'lockedOut'
        return this.#window.some((buzz) => buzz.teamId === teamId) ? 'pressed' : 'armed'
      case 'answering':
        if (phase.teamId === teamId) return 'first'
        return this.#lockedOut.has(teamId) ? 'lockedOut' : 'waiting'
    }
  }
}
