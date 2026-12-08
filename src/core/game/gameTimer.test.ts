// Port of Macpardy's GameTimerLoggingTests, plus the anchor, expiry and warning rules that
// Macpardy covered through its run-loop timer.
import { describe, expect, it } from 'vitest'
import { captureLogs } from '../logging/captureLogs'
import { GameTimer } from './gameTimer'
import { makeTestDeps } from './testing'

function makeTimer(name: string, seconds: number) {
  const deps = makeTestDeps()
  return { timer: new GameTimer(name, seconds, deps), deps }
}

describe('GameTimerLoggingTests', () => {
  it('start, pause, resume and reset', () => {
    const { timer } = makeTimer('Question timer', 15)
    const log = captureLogs(() => {
      timer.start()
      timer.addSeconds(-5)
      timer.stop()
      timer.start()
      timer.stop()
      timer.reset()
    })
    expect(log.messages).toEqual([
      'state: Question timer started at 15.0s of 15.0s',
      'state: Question timer -5s: 15.0s → 10.0s',
      'state: Question timer paused at 10.0s',
      'state: Question timer resumed at 10.0s of 15.0s',
      'state: Question timer paused at 10.0s',
      'state: Question timer reset from 10.0s to 15.0s',
    ])
  })

  it('stopping a stopped timer or resetting a full one logs nothing', () => {
    const { timer } = makeTimer('Response timer', 5)
    const log = captureLogs(() => {
      timer.stop()
      timer.reset()
    })
    expect(log.entries).toEqual([])
  })
})

describe('GameTimer', () => {
  it('counts down from the clock without ticking', () => {
    const { timer, deps } = makeTimer('Question timer', 15)
    timer.start()
    deps.scheduler.advance(2_500)
    expect(timer.remainingSeconds).toBeCloseTo(12.5, 3)
    timer.stop()
    deps.scheduler.advance(10_000)
    expect(timer.remainingSeconds).toBeCloseTo(12.5, 3)
    expect(timer.state()).toMatchObject({ running: false, remainingAtAnchorMs: 12_500 })
  })

  it('expires at zero, stops and logs once', () => {
    const { timer, deps } = makeTimer('Question timer', 15)
    timer.start()
    const log = captureLogs(() => {
      deps.scheduler.advance(15_000)
    })
    expect(log.messages).toEqual(['state: Question timer expired'])
    expect(timer.isExpired).toBe(true)
    expect(timer.isRunning).toBe(false)
    expect(timer.remainingSeconds).toBe(0)
  })

  it('added time after expiry clears it; reset clears it too', () => {
    const { timer } = makeTimer('Question timer', 15)
    timer.addSeconds(-100)
    expect(timer.isExpired).toBe(true)
    timer.addSeconds(5)
    expect(timer.isExpired).toBe(false)
    timer.addSeconds(-100)
    timer.reset()
    expect(timer.isExpired).toBe(false)
    expect(timer.remainingSeconds).toBe(15)
  })

  it('reset with seconds changes the starting time', () => {
    const { timer } = makeTimer('Question timer', 15)
    timer.reset(30)
    expect(timer.startingSeconds).toBe(30)
    expect(timer.remainingSeconds).toBe(30)
  })

  it('running out of time by taking it away expires a running timer', () => {
    const { timer } = makeTimer('Question timer', 15)
    timer.start()
    timer.addSeconds(-60)
    expect(timer.isExpired).toBe(true)
    expect(timer.isRunning).toBe(false)
  })

  it('tells listeners about changes, not ticks', () => {
    const { timer, deps } = makeTimer('Question timer', 15)
    let changes = 0
    timer.onChange(() => changes++)
    timer.start()
    deps.scheduler.advance(5_000)
    expect(changes).toBe(1)
    deps.scheduler.advance(10_000)
    expect(changes).toBe(2)
  })
})

describe('GameTimer warning sound', () => {
  it('plays in the last five seconds, timed to end at zero', () => {
    const { timer, deps } = makeTimer('Question timer', 15)
    timer.start()
    deps.scheduler.advance(9_999)
    expect(deps.sound.commands).toEqual([])
    deps.scheduler.advance(1)
    expect(deps.sound.commands).toEqual([{ kind: 'play', effect: 'timer_warning', fromSeconds: 0 }])
    deps.scheduler.advance(5_000)
    expect(timer.isExpired).toBe(true)
    // The closing tone finishes on its own.
    expect(deps.sound.commands).toHaveLength(1)
  })

  it('resumes at its offset when started inside the warning', () => {
    const { timer, deps } = makeTimer('Question timer', 15)
    timer.addSeconds(-12)
    timer.start()
    expect(deps.sound.commands).toEqual([{ kind: 'play', effect: 'timer_warning', fromSeconds: 2 }])
  })

  it('stops on pause and reset', () => {
    const { timer, deps } = makeTimer('Question timer', 15)
    timer.start()
    deps.scheduler.advance(11_000)
    timer.stop()
    expect(deps.sound.commands.at(-1)).toEqual({ kind: 'stop', effect: 'timer_warning' })
    timer.start()
    expect(deps.sound.commands.at(-1)).toEqual({
      kind: 'play',
      effect: 'timer_warning',
      fromSeconds: 1,
    })
    timer.reset()
    expect(deps.sound.commands.at(-1)).toEqual({ kind: 'stop', effect: 'timer_warning' })
  })

  it('added time during the warning cuts it short for this clue', () => {
    const { timer, deps } = makeTimer('Question timer', 15)
    timer.start()
    deps.scheduler.advance(11_000)
    timer.addSeconds(5)
    expect(deps.sound.commands.at(-1)).toEqual({ kind: 'stop', effect: 'timer_warning' })
    deps.scheduler.advance(8_000)
    expect(deps.sound.commands.filter((c) => c.kind === 'play')).toHaveLength(1)
    // A reset re-arms it.
    timer.reset()
    timer.start()
    deps.scheduler.advance(10_000)
    expect(deps.sound.commands.filter((c) => c.kind === 'play')).toHaveLength(2)
  })

  it('never plays on timers no longer than the warning', () => {
    const { timer, deps } = makeTimer('Response timer', 5)
    timer.start()
    deps.scheduler.advance(5_000)
    expect(deps.sound.commands).toEqual([])
  })
})
