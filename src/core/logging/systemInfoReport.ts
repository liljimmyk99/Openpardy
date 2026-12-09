// The `system-info.txt` in a log export (Macpardy `SystemInfoReport`). Macpardy's `macOS:` and
// `Mac model:` lines become `OS:` and `Machine:` (PORTING.md §5).

import { PROTOCOL_VERSION } from '../buzzer/constants'
import { preferredAddress, type LocalAddress } from '../buzzer/preferredAddress'

export interface SystemInfoSnapshot {
  /** Epoch milliseconds. */
  readonly exportedAt: number
  /** IANA name, e.g. `Europe/Athens`. */
  readonly timeZone: string
  readonly appVersion: string
  /** e.g. `macOS 15.3 (24D60)`, `Windows 11 Pro 10.0.22631`. */
  readonly os: string
  /** e.g. `arm64, Apple M2`. */
  readonly machine: string
  readonly buzzerPort: number
  readonly serverRunning: boolean
  readonly joinedPhones: number
  readonly teamCount: number
  readonly addresses: readonly LocalAddress[]
}

const row = (label: string, value: string): string => `${`${label}:`.padEnd(18)}${value}`

export function buildSystemInfoReport(info: SystemInfoSnapshot): string {
  const joinAddress = preferredAddress(info.addresses)
  const addresses =
    info.addresses.length === 0
      ? '  (none)'
      : info.addresses
          .map((address) => {
            const marker =
              joinAddress !== undefined &&
              address.interface === joinAddress.interface &&
              address.ip === joinAddress.ip
                ? '  ← used for the join link'
                : ''
            return `  ${address.interface}  ${address.ip}${marker}`
          })
          .join('\n')
  const exported = new Date(info.exportedAt).toISOString().replace(/\.\d{3}Z$/, 'Z')
  return (
    [
      'Openpardy log export',
      row('Exported', exported),
      row('Time zone', info.timeZone),
      '',
      row('App', `Openpardy ${info.appVersion}`),
      row('OS', info.os),
      row('Machine', info.machine),
      '',
      row('Buzzer port', String(info.buzzerPort)),
      row('Protocol version', String(PROTOCOL_VERSION)),
      row('Server running', info.serverRunning ? 'yes' : 'no'),
      row('Phones joined', String(info.joinedPhones)),
      row('Teams', String(info.teamCount)),
      '',
      'Local IPv4 addresses:',
      addresses,
    ].join('\n') + '\n'
  )
}
