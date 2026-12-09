// The computer's IPv4 addresses (Macpardy `LocalNetworkInterfaces.current`). Which one phones
// should use is decided in core/buzzer/preferredAddress.ts.

import { networkInterfaces } from 'node:os'
import type { LocalAddress } from '../../core/buzzer/preferredAddress'

/** Every non-internal IPv4 address, in system order. */
export function currentAddresses(): LocalAddress[] {
  const addresses: LocalAddress[] = []
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    for (const entry of entries ?? []) {
      // Node 18.0–18.3 reported the family as a number.
      const family: unknown = entry.family
      if ((family === 'IPv4' || family === 4) && !entry.internal) {
        addresses.push({ interface: name, ip: entry.address })
      }
    }
  }
  return addresses
}
