// Port of Macpardy's LocalNetworkInterfacesTests, plus the Windows and Linux names.
import { describe, expect, it } from 'vitest'
import { describeNetwork, isPrivateIPv4, preferredAddress } from './preferredAddress'

const address = (iface: string, ip: string) => ({ interface: iface, ip })

describe('preferredAddress', () => {
  it('prefers en interfaces', () => {
    expect(
      preferredAddress([
        address('utun3', '10.8.0.2'),
        address('bridge100', '192.168.64.1'),
        address('en0', '192.168.1.10'),
        address('en5', '192.168.2.10'),
      ])?.ip,
    ).toBe('192.168.1.10')
  })

  it('falls back to any interface that is not ignored', () => {
    expect(
      preferredAddress([
        address('utun3', '10.8.0.2'),
        address('awdl0', '169.254.1.1'),
        address('pdp_ip0', '10.20.30.40'),
      ])?.interface,
    ).toBe('pdp_ip0')
  })

  it('finds no usable interface', () => {
    expect(preferredAddress([])).toBeUndefined()
    expect(preferredAddress([address('utun0', '10.0.0.1')])).toBeUndefined()
  })

  it('skips Windows virtual adapters for Wi-Fi', () => {
    expect(
      preferredAddress([
        address('vEthernet (WSL)', '172.20.0.1'),
        address('VirtualBox Host-Only Network', '192.168.56.1'),
        address('Wi-Fi', '192.168.0.23'),
      ])?.interface,
    ).toBe('Wi-Fi')
  })

  it('skips Linux container bridges for the wireless adapter', () => {
    expect(
      preferredAddress([
        address('docker0', '172.17.0.1'),
        address('br-1a2b3c', '172.18.0.1'),
        address('virbr0', '192.168.122.1'),
        address('wlp2s0', '192.168.1.42'),
      ])?.interface,
    ).toBe('wlp2s0')
  })

  it('prefers a private address over a public one on the same kind of adapter', () => {
    expect(
      preferredAddress([address('eth0', '203.0.113.5'), address('eth1', '10.0.0.7')])?.ip,
    ).toBe('10.0.0.7')
  })

  it('never picks a link-local address', () => {
    expect(preferredAddress([address('en0', '169.254.3.4')])).toBeUndefined()
  })

  it('recognizes private ranges', () => {
    expect(isPrivateIPv4('10.1.2.3')).toBe(true)
    expect(isPrivateIPv4('172.16.0.1')).toBe(true)
    expect(isPrivateIPv4('172.32.0.1')).toBe(false)
    expect(isPrivateIPv4('192.168.1.1')).toBe(true)
    expect(isPrivateIPv4('8.8.8.8')).toBe(false)
    expect(isPrivateIPv4('nope')).toBe(false)
  })

  it('summarizes the network for log lines', () => {
    expect(describeNetwork([address('en0', '192.168.1.10'), address('utun3', '10.8.0.2')])).toBe(
      'en0 192.168.1.10, utun3 10.8.0.2',
    )
    expect(describeNetwork([])).toBe('unavailable')
    expect(describeNetwork([address('en0', '169.254.1.1')])).toBe('unavailable')
  })
})
