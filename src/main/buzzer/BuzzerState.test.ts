// Port of Macpardy's BuzzerStateTests and BuzzerStateLoggingTests against a FakeBuzzerBackend.
// Room events arrive synchronously here, so the Swift `waitUntil` helpers aren't needed.

import { beforeEach, describe, expect, it } from 'vitest'
import type { BuzzerTeam } from '../../core/buzzer/messages'
import { captureLogs } from '../../core/logging/captureLogs'
import { BuzzerState } from './BuzzerState'
import { FakeBuzzerBackend } from './testing/FakeBuzzerBackend'

const blue: BuzzerTeam = {
  id: 'B1B1B1B1-0000-4000-8000-000000000001',
  name: 'Blue',
  color: '#0000FF',
  claimed: false,
}
const red: BuzzerTeam = {
  id: 'E0E0E0E0-0000-4000-8000-000000000002',
  name: 'Red',
  color: '#FF0000',
  claimed: false,
}

let backend: FakeBuzzerBackend
let enabled: boolean
let state: BuzzerState

beforeEach(() => {
  backend = new FakeBuzzerBackend()
  enabled = true
  state = new BuzzerState({ createBackend: () => backend, enabled: () => enabled })
})

describe('BuzzerState', () => {
  describe('start and stop', () => {
    it('takes the PIN and URLs from the backend', async () => {
      await state.startServer()
      expect(state.isRunning).toBe(true)
      expect(state.startError).toBeUndefined()
      expect(state.joinCode).toBe('AAAAAA')
      expect(state.baseUrl).toBe('http://192.168.1.20:8472')
      expect(state.joinUrl).toBe('http://192.168.1.20:8472?code=AAAAAA')
    })

    it('stops the old session on restart and rotates the PIN', async () => {
      await state.startServer()
      await state.startServer()
      expect(state.joinCode).toBe('BBBBBB')
      expect(
        backend.calls.filter((entry) => entry.call === 'start' || entry.call === 'stop'),
      ).toEqual([{ call: 'start' }, { call: 'stop' }, { call: 'start' }])
    })

    it("shows the backend's reason when start fails", async () => {
      backend.startError = new Error('Port in use')
      await state.startServer()
      expect(state.isRunning).toBe(false)
      expect(state.startError).toBe('Port in use')
      expect(state.joinCode).toBe('')
      expect(state.joinUrl).toBeUndefined()
      expect(state.baseUrl).toBeUndefined()
    })

    it('clears an earlier error on start', async () => {
      backend.startError = new Error('Port in use')
      await state.startServer()
      await state.startServer()
      expect(state.startError).toBeUndefined()
      expect(state.isRunning).toBe(true)
    })

    it('does not start the backend when buzzers are off in Settings', async () => {
      enabled = false
      await state.startServer()
      expect(state.isRunning).toBe(false)
      expect(backend.calls.some((entry) => entry.call === 'start')).toBe(false)
    })

    it('clears the session on stop', async () => {
      await state.startServer()
      backend.emit({ kind: 'claimedTeams', teamIds: new Set([blue.id]) })
      backend.emit({ kind: 'connectedCount', count: 1 })
      backend.emit({ kind: 'firstBuzz', teamId: blue.id })
      expect(state.firstBuzzTeamId).toBe(blue.id)
      state.setJoinScreenOnDisplay(true)
      await state.stopServer()
      expect(backend.calls.at(-1)).toEqual({ call: 'stop' })
      expect(state.isRunning).toBe(false)
      expect(state.joinCode).toBe('')
      expect(state.joinUrl).toBeUndefined()
      expect(state.baseUrl).toBeUndefined()
      expect(state.connectedCount).toBe(0)
      expect(state.claimedTeamIds.size).toBe(0)
      expect(state.disconnectedTeamIds.size).toBe(0)
      expect(state.firstBuzzTeamId).toBeUndefined()
      expect(state.isJoinScreenOnDisplay).toBe(false)
    })

    it('draws the QR code for the join link', async () => {
      state = new BuzzerState({
        createBackend: () => backend,
        enabled: () => true,
        qrCode: (url) => Promise.resolve(`qr:${url}`),
      })
      await state.startServer()
      expect(state.view().qrDataUrl).toBe('qr:http://192.168.1.20:8472?code=AAAAAA')
    })
  })

  describe('resync', () => {
    it("replays the game's current state on start", async () => {
      state.syncTeams([blue, red])
      state.syncScores({ [blue.id]: 400, [red.id]: 200 })
      state.setMode('armed')
      state.openWagering({ [blue.id]: 400, [red.id]: 200 }, { [blue.id]: 100 })
      state.setAnswering('open', { [red.id]: 'What is Ohio?' })
      await state.startServer()
      expect(backend.callsSinceStart).toEqual([
        { call: 'teams', teams: [blue, red] },
        { call: 'scores', scores: { [blue.id]: 400, [red.id]: 200 } },
        { call: 'mode', mode: 'armed' },
        {
          call: 'openWagering',
          limits: { [blue.id]: 400, [red.id]: 200 },
          wagers: { [blue.id]: 100 },
        },
        { call: 'answering', window: 'open', answers: { [red.id]: 'What is Ohio?' } },
      ])
    })

    it('skips wagering when closed and drops closed answers', async () => {
      state.openWagering({ [blue.id]: 400 }, {})
      state.closeWagering()
      state.setAnswering('closed', { [blue.id]: 'ignored' })
      await state.startServer()
      expect(backend.callsSinceStart).toEqual([
        { call: 'teams', teams: [] },
        { call: 'scores', scores: {} },
        { call: 'mode', mode: 'disabled' },
        { call: 'answering', window: 'closed', answers: {} },
      ])
    })

    it('includes wagers from phones and the host', async () => {
      let wagerArrived = false
      state.onWagerSubmitted = () => {
        wagerArrived = true
      }
      state.openWagering({ [blue.id]: 400, [red.id]: 200 }, {})
      await state.startServer()
      backend.emit({ kind: 'wager', submission: { teamId: blue.id, amount: 300 } })
      expect(wagerArrived).toBe(true)
      state.hostSetWager(red.id, 50)
      backend.clearCalls()
      state.resync()
      expect(backend.calls).toContainEqual({
        call: 'openWagering',
        limits: { [blue.id]: 400, [red.id]: 200 },
        wagers: { [blue.id]: 300, [red.id]: 50 },
      })
    })
  })

  describe('commands', () => {
    it('reach the backend', async () => {
      await state.startServer()
      backend.clearCalls()
      state.teamAnsweredWrong(blue.id)
      state.teamAnsweredCorrect()
      state.setResponseTimer(blue.id, 5)
      state.setResponseTimer(undefined, 0)
      state.closeWagering()
      state.hostSetWager(red.id, undefined)
      state.removePhone(red.id)
      state.broadcastPhase('board')
      expect(backend.calls).toEqual([
        { call: 'wrong', teamId: blue.id },
        { call: 'correct' },
        { call: 'responseTimer', teamId: blue.id, seconds: 5 },
        { call: 'responseTimer', teamId: undefined, seconds: 0 },
        { call: 'closeWagering' },
        { call: 'setWager', teamId: red.id, amount: undefined },
        { call: 'removePhone', teamId: red.id },
        { call: 'phase', phase: 'board' },
      ])
    })
  })

  describe('events', () => {
    it('track disconnected teams from claims', async () => {
      await state.startServer()
      backend.emit({ kind: 'claimedTeams', teamIds: new Set([blue.id, red.id]) })
      expect(state.claimedTeamIds).toEqual(new Set([blue.id, red.id]))
      backend.emit({ kind: 'claimedTeams', teamIds: new Set([red.id]) })
      expect(state.claimedTeamIds).toEqual(new Set([red.id]))
      expect(state.disconnectedTeamIds).toEqual(new Set([blue.id]))
    })

    it('update the count and first buzz', async () => {
      const firstBuzzes: (string | undefined)[] = []
      state.onFirstBuzz = (teamId) => firstBuzzes.push(teamId)
      await state.startServer()
      backend.emit({ kind: 'connectedCount', count: 2 })
      backend.emit({ kind: 'firstBuzz', teamId: red.id })
      expect(state.firstBuzzTeamId).toBe(red.id)
      expect(state.connectedCount).toBe(2)
      expect(firstBuzzes).toEqual([red.id])
    })

    it('hand submissions to the callbacks', async () => {
      const wagers: unknown[] = []
      const answers: unknown[] = []
      state.onWagerSubmitted = (submission) => wagers.push(submission)
      state.onAnswerSubmitted = (submission) => answers.push(submission)
      await state.startServer()
      backend.emit({ kind: 'wager', submission: { teamId: blue.id, amount: 300 } })
      backend.emit({ kind: 'answer', submission: { teamId: blue.id, answer: 'What is Ohio?' } })
      expect(wagers).toEqual([{ teamId: blue.id, amount: 300 }])
      expect(answers).toEqual([{ teamId: blue.id, answer: 'What is Ohio?' }])
    })

    it('stop and show the reason on a failure', async () => {
      await state.startServer()
      backend.emit({ kind: 'failed', description: 'Listener failed' })
      expect(state.isRunning).toBe(false)
      expect(state.startError).toBe('Listener failed')
    })

    it('are ignored from a stopped session', async () => {
      await state.startServer()
      await state.stopServer()
      backend.emit({ kind: 'connectedCount', count: 3 })
      expect(state.connectedCount).toBe(0)
    })

    it('notify the windows of each change', async () => {
      let changes = 0
      state.onChange(() => {
        changes += 1
      })
      await state.startServer()
      const afterStart = changes
      backend.emit({ kind: 'connectedCount', count: 1 })
      expect(changes).toBe(afterStart + 1)
    })
  })

  describe('external server connection', () => {
    it('shows reconnecting until the backend is back, then resyncs', async () => {
      state.syncTeams([blue])
      state.setMode('armed')
      await state.startServer()
      backend.clearCalls()
      backend.setStatus({ kind: 'reconnecting' })
      expect(state.isReconnecting).toBe(true)
      // The game keeps its PIN and QR code while reconnecting.
      expect(state.isRunning).toBe(true)
      backend.setStatus({ kind: 'connected' })
      expect(state.isReconnecting).toBe(false)
      expect(backend.calls[0]).toEqual({ call: 'teams', teams: [blue] })
      expect(backend.calls).toContainEqual({ call: 'mode', mode: 'armed' })
    })

    it('shows an error and stops running when the room ended', async () => {
      await state.startServer()
      backend.setStatus({ kind: 'reconnecting' })
      backend.setStatus({ kind: 'ended', reason: 'grace period over' })
      expect(state.isReconnecting).toBe(false)
      expect(state.isRunning).toBe(false)
      expect(state.startError).toBeDefined()
    })

    it('clears reconnecting on stop', async () => {
      await state.startServer()
      backend.setStatus({ kind: 'reconnecting' })
      await state.stopServer()
      expect(state.isReconnecting).toBe(false)
    })
  })

  describe('logging', () => {
    it('logs mode changes once, under buzzer', () => {
      const log = captureLogs(() => {
        state.setMode('armed')
        state.setMode('armed')
        state.setMode('disabled')
      })
      expect(log.messages).toEqual([
        'state: BuzzerState.mode: disabled → armed',
        'state: BuzzerState.mode: armed → disabled',
      ])
      expect(log.entries.every((entry) => entry.category === 'buzzer')).toBe(true)
    })

    it('names the team in a lockout', () => {
      state.syncTeams([blue])
      const log = captureLogs(() => {
        state.teamAnsweredWrong(blue.id)
      })
      expect(log.messages).toEqual([
        "state: Buzzer lockout: 'Blue' answered wrong; other teams re-armed",
      ])
      expect(log.entries[0]?.team).toBe('Blue')
    })

    it('logs the join screen toggle once', () => {
      const log = captureLogs(() => {
        state.setJoinScreenOnDisplay(true)
        state.setJoinScreenOnDisplay(true)
      })
      expect(log.messages).toEqual(['state: BuzzerState.joinScreenOnDisplay: false → true'])
    })

    it('never logs the Game PIN or a Final answer', async () => {
      state.syncTeams([blue])
      await state.startServer()
      const log = captureLogs(() => {
        backend.emit({ kind: 'answer', submission: { teamId: blue.id, answer: 'What is Ohio?' } })
        state.setAnswering('locked', { [blue.id]: 'What is Ohio?' })
        void state.stopServer()
      })
      expect(log.messages.some((message) => message.includes('Ohio'))).toBe(false)
      expect(log.messages.some((message) => message.includes('AAAAAA'))).toBe(false)
      expect(log.messages).toContain("state: Final answer from phone: 'Blue' (length 13)")
    })
  })
})
