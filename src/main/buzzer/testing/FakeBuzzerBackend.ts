// A backend that records every call and lets tests send room events and status changes
// (Macpardy `FakeBuzzerBackend`).

import type { BuzzerMode } from '../../../core/buzzer/engine'
import type { FinalAnswerWindow } from '../../../core/buzzer/finalAnswerBook'
import type { BuzzerTeam } from '../../../core/buzzer/messages'
import type { BuzzerRoomEvent } from '../../../core/buzzer/room/BuzzerRoomEvent'
import type { BuzzerBackend, BuzzerBackendSession, BuzzerConnectionStatus } from '../BuzzerBackend'

export type FakeBackendCall =
  | { readonly call: 'start' }
  | { readonly call: 'stop' }
  | { readonly call: 'teams'; readonly teams: readonly BuzzerTeam[] }
  | { readonly call: 'scores'; readonly scores: Readonly<Record<string, number>> }
  | { readonly call: 'mode'; readonly mode: BuzzerMode }
  | { readonly call: 'wrong'; readonly teamId: string }
  | { readonly call: 'correct' }
  | {
      readonly call: 'responseTimer'
      readonly teamId: string | undefined
      readonly seconds: number
    }
  | {
      readonly call: 'openWagering'
      readonly limits: Readonly<Record<string, number>>
      readonly wagers: Readonly<Record<string, number>>
    }
  | { readonly call: 'closeWagering' }
  | { readonly call: 'setWager'; readonly teamId: string; readonly amount: number | undefined }
  | {
      readonly call: 'answering'
      readonly window: FinalAnswerWindow
      readonly answers: Readonly<Record<string, string>>
    }
  | { readonly call: 'removePhone'; readonly teamId: string }
  | { readonly call: 'phase'; readonly phase: string }

export class FakeBuzzerBackend implements BuzzerBackend {
  onStatusChange: ((status: BuzzerConnectionStatus) => void) | undefined
  calls: FakeBackendCall[] = []
  /** Thrown by the next `start()`, then cleared. */
  startError: Error | undefined
  readonly #codes = ['AAAAAA', 'BBBBBB', 'CCCCCC', 'DDDDDD']
  #listeners = new Set<(event: BuzzerRoomEvent) => void>()

  /** The calls after the last `start`. */
  get callsSinceStart(): FakeBackendCall[] {
    const index = this.calls.map((entry) => entry.call).lastIndexOf('start')
    return index === -1 ? this.calls : this.calls.slice(index + 1)
  }

  clearCalls(): void {
    this.calls = []
  }

  emit(event: BuzzerRoomEvent): void {
    for (const listener of this.#listeners) listener(event)
  }

  setStatus(status: BuzzerConnectionStatus): void {
    this.onStatusChange?.(status)
  }

  start(): Promise<BuzzerBackendSession> {
    this.calls.push({ call: 'start' })
    const error = this.startError
    if (error) {
      this.startError = undefined
      return Promise.reject(error)
    }
    const code = this.#codes.shift() ?? 'ZZZZZZ'
    this.#listeners = new Set()
    const listeners = this.#listeners
    return Promise.resolve({
      joinCode: code,
      baseUrl: 'http://192.168.1.20:8472',
      joinUrl: `http://192.168.1.20:8472?code=${code}`,
      onEvent: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    })
  }

  stop(): Promise<void> {
    this.calls.push({ call: 'stop' })
    this.#listeners = new Set()
    return Promise.resolve()
  }

  updateTeams(teams: readonly BuzzerTeam[]): void {
    this.calls.push({ call: 'teams', teams })
  }
  updateScores(scores: Readonly<Record<string, number>>): void {
    this.calls.push({ call: 'scores', scores })
  }
  setBuzzerMode(mode: BuzzerMode): void {
    this.calls.push({ call: 'mode', mode })
  }
  markWrong(teamId: string): void {
    this.calls.push({ call: 'wrong', teamId })
  }
  markCorrect(): void {
    this.calls.push({ call: 'correct' })
  }
  setResponseTimer(teamId: string | undefined, seconds: number): void {
    this.calls.push({ call: 'responseTimer', teamId, seconds })
  }
  openWagering(
    limits: Readonly<Record<string, number>>,
    wagers: Readonly<Record<string, number>>,
  ): void {
    this.calls.push({ call: 'openWagering', limits, wagers: { ...wagers } })
  }
  closeWagering(): void {
    this.calls.push({ call: 'closeWagering' })
  }
  setWager(teamId: string, amount: number | undefined): void {
    this.calls.push({ call: 'setWager', teamId, amount })
  }
  setAnswering(window: FinalAnswerWindow, answers: Readonly<Record<string, string>>): void {
    this.calls.push({ call: 'answering', window, answers: { ...answers } })
  }
  removePhone(teamId: string): void {
    this.calls.push({ call: 'removePhone', teamId })
  }
  broadcastPhase(phase: string): void {
    this.calls.push({ call: 'phase', phase })
  }
}
