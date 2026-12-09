// Port of LogExporterTests.testSystemInfoListsBuzzerAndAddresses.
import { describe, expect, it } from 'vitest'
import { PROTOCOL_VERSION } from '../buzzer/constants'
import { buildSystemInfoReport, type SystemInfoSnapshot } from './systemInfoReport'

const snapshot: SystemInfoSnapshot = {
  exportedAt: 1_793_628_202_123,
  timeZone: 'Europe/Athens',
  appVersion: '1.2.0',
  os: 'macOS 15.3',
  machine: 'arm64, Apple M2',
  buzzerPort: 8472,
  serverRunning: true,
  joinedPhones: 2,
  teamCount: 3,
  addresses: [
    { interface: 'utun3', ip: '10.0.0.2' },
    { interface: 'en0', ip: '192.168.1.10' },
  ],
}

describe('buildSystemInfoReport', () => {
  it('lists the buzzer and addresses', () => {
    const report = buildSystemInfoReport(snapshot)
    expect(report).toContain('Buzzer port:      8472')
    expect(report).toContain(`Protocol version: ${PROTOCOL_VERSION}`)
    expect(report).toContain('Server running:   yes')
    expect(report).toContain('Teams:            3')
    expect(report).toContain('en0  192.168.1.10  ← used for the join link')
    expect(report).toContain('utun3  10.0.0.2\n')
    expect(report).toContain('Machine:          arm64, Apple M2')
    expect(report).toContain('Exported:         2026-11-02T14:03:22Z')
    expect(report.endsWith('\n')).toBe(true)
  })

  it('says none when there are no addresses', () => {
    const report = buildSystemInfoReport({ ...snapshot, addresses: [], serverRunning: false })
    expect(report).toContain('Server running:   no')
    expect(report).toContain('Local IPv4 addresses:\n  (none)\n')
  })
})
