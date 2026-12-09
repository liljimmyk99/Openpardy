// Which of the computer's IPv4 addresses phones should use to reach the built-in server
// (Macpardy `LocalNetworkInterfaces.preferred` and `NetworkPathSummary`). Macpardy only had
// macOS interface names; Windows and Linux add their own, so the rule is extended
// (PORTING.md §5): skip virtual, VPN and container adapters, then prefer a private address on a
// Wi-Fi or Ethernet adapter.

export interface LocalAddress {
  /** The OS interface name: `en0`, `eth0`, `wlp2s0`, `Wi-Fi`, `Ethernet 2`, … */
  readonly interface: string
  readonly ip: string
}

export const describeAddress = (address: LocalAddress): string =>
  `${address.interface} ${address.ip}`

/** VPN, bridge, AirDrop, virtual machine and container interfaces phones can't reach. */
export const IGNORED_INTERFACE_PREFIXES = [
  // macOS (Macpardy's list)
  'utun',
  'bridge',
  'awdl',
  'llw',
  'ap',
  'gif',
  'stf',
  // Linux
  'docker',
  'br-',
  'veth',
  'virbr',
  'vmnet',
  'tun',
  'tap',
  'tailscale',
  'zt',
  'wg',
  'lxc',
  'lxd',
  'cni',
  'flannel',
  // Windows
  'vethernet',
  'virtualbox',
  'vmware',
  'zerotier',
  'hamachi',
  'npcap',
  'bluetooth',
] as const

/** Names of the physical Wi-Fi and Ethernet adapters on each platform. */
const PREFERRED_INTERFACE_PREFIXES = ['en', 'eth', 'wl', 'wi-fi', 'wifi', 'ethernet', 'wlan']

const isIgnored = (name: string): boolean => {
  const lower = name.toLowerCase()
  return IGNORED_INTERFACE_PREFIXES.some((prefix) => lower.startsWith(prefix))
}

const isPreferredName = (name: string): boolean => {
  const lower = name.toLowerCase()
  return PREFERRED_INTERFACE_PREFIXES.some((prefix) => lower.startsWith(prefix))
}

/** RFC 1918 private ranges: what a home or venue router hands out. */
export function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return false
  const [a = -1, b = -1] = parts
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

const isLinkLocal = (ip: string): boolean => ip.startsWith('169.254.')

/**
 * The address phones can most likely reach, or undefined when there is none. In order:
 * a private address on a Wi-Fi/Ethernet adapter, any address on one, any private address on
 * an adapter that isn't ignored, then any address on one that isn't ignored (Macpardy's
 * fallback). Link-local addresses are never picked.
 */
export function preferredAddress(addresses: readonly LocalAddress[]): LocalAddress | undefined {
  const usable = addresses.filter(
    (address) => !isIgnored(address.interface) && !isLinkLocal(address.ip),
  )
  const named = usable.filter((address) => isPreferredName(address.interface))
  return (
    named.find((address) => isPrivateIPv4(address.ip)) ??
    named[0] ??
    usable.find((address) => isPrivateIPv4(address.ip)) ??
    usable[0]
  )
}

/** A one-line summary of the usable network for log lines: `en0 192.168.1.10` or `unavailable`. */
export function describeNetwork(addresses: readonly LocalAddress[]): string {
  const usable = addresses.filter((address) => !isLinkLocal(address.ip))
  return usable.length === 0 ? 'unavailable' : usable.map(describeAddress).join(', ')
}
