import { describe, expect, it } from 'vitest'
import { decodePhoneReport, summarizePhoneReport } from './phoneReport'

describe('summarizePhoneReport', () => {
  it('reads a watchdog loss after a hidden page plainly', () => {
    expect(
      summarizePhoneReport({
        cause: 'watchdog',
        connectedMs: 720_000,
        hiddenMs: 38_000,
        hiddenAtLoss: false,
        secondsSince: 41,
      }),
    ).toBe(
      'previous connection lost 41s ago after 12m — the phone heard nothing from the Mac for 5s (watchdog); page was hidden for 38s (screen locked or app switched)',
    )
  })

  it('includes the close code and reason of a socket close', () => {
    expect(
      summarizePhoneReport({
        cause: 'socketClose',
        closeCode: 1006,
        closeReason: 'bye',
        hiddenMs: 0,
        hiddenAtLoss: false,
      }),
    ).toBe(
      'previous connection lost — the socket closed (1006 abnormal closure) “bye”; page stayed visible',
    )
  })

  it('prefers hidden-at-loss over the hidden time', () => {
    expect(
      summarizePhoneReport({ cause: 'socketError', hiddenMs: 5_000, hiddenAtLoss: true }),
    ).toBe(
      'previous connection lost — the socket reported an error; page was hidden when it was lost (hidden for 5s): screen locked or app switched',
    )
  })

  it('describes removal and the end of the session', () => {
    expect(summarizePhoneReport({ cause: 'removed', secondsSince: 3 })).toBe(
      'previous connection was removed by the host 3s ago',
    )
    expect(summarizePhoneReport({ cause: 'sessionEnded' })).toBe(
      'previous connection ended with the game session',
    )
  })
})

describe('decodePhoneReport', () => {
  it('has no report for an empty or unusable object', () => {
    expect(decodePhoneReport({})).toBeUndefined()
    expect(decodePhoneReport('garbage')).toBeUndefined()
    expect(decodePhoneReport(null)).toBeUndefined()
    expect(decodePhoneReport({ hiddenAtLoss: false })).toEqual({ hiddenAtLoss: false })
  })

  it('clamps numbers, truncates strings and drops an unknown cause', () => {
    expect(
      decodePhoneReport({
        cause: 'aliens',
        closeCode: 99_999,
        closeReason: 'x'.repeat(100),
        connectedMs: 12.7,
        hiddenMs: -5,
        secondsSince: 1e20,
      }),
    ).toEqual({
      closeCode: 4999,
      closeReason: 'x'.repeat(64),
      connectedMs: 12,
      hiddenMs: 0,
      secondsSince: 30 * 24 * 60 * 60,
    })
  })

  it('loses only the field that is wrong', () => {
    expect(decodePhoneReport({ cause: 'watchdog', connectedMs: 'soon' })).toEqual({
      cause: 'watchdog',
    })
  })
})
