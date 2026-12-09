// The built-in backend end to end on 127.0.0.1, plus its network watcher and the Node error
// helpers (Macpardy's DisconnectReasonTests network cases).

import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { captureLogs } from '../../core/logging/captureLogs'
import { fixedClock } from '../../core/util/clock'
import { testScheduler } from '../../core/util/scheduler'
import { AppLogger } from '../logging/AppLogger'
import { systemClock } from '../util/systemClock'
import { systemScheduler } from '../util/systemScheduler'
import { BuzzerBackendError } from './BuzzerBackend'
import { describeNodeError, remoteKey } from './disconnectReasonNode'
import { EmbeddedBackend, joinUrls } from './EmbeddedBackend'
import { NETWORK_POLL_MS, NetworkWatcher } from './NetworkWatcher'
import { httpGet } from './testing/httpGet'

const pagePath = join(import.meta.dirname, '..', '..', '..', 'resources', 'buzzer', 'buzzer.html')
const backends: EmbeddedBackend[] = []

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.stop()
})

function makeBackend(addresses = [{ interface: 'en0', ip: '127.0.0.1' }]): EmbeddedBackend {
  const backend = new EmbeddedBackend({
    port: () => 0,
    pagePath,
    addresses: () => addresses,
    clock: systemClock,
    scheduler: systemScheduler,
    randomInt: () => 0,
    host: '127.0.0.1',
  })
  backends.push(backend)
  return backend
}

describe('EmbeddedBackend', () => {
  it('builds join URLs without a slash before the code', () => {
    expect(joinUrls('192.168.1.10', 8472, 'ABC123')).toEqual({
      base: 'http://192.168.1.10:8472',
      join: 'http://192.168.1.10:8472?code=ABC123',
    })
  })

  it('starts a server phones can load the page from', async () => {
    const session = await makeBackend().start()
    expect(session.joinCode).toBe('AAAAAA')
    expect(session.joinUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\?code=AAAAAA$/)
    const page = await httpGet(session.baseUrl)
    expect(page.status).toBe(200)
  })

  it('refuses to start without a usable address', async () => {
    const backend = makeBackend([{ interface: 'utun3', ip: '10.8.0.2' }])
    await expect(backend.start()).rejects.toBeInstanceOf(BuzzerBackendError)
    await expect(backend.start()).rejects.toMatchObject({
      key: 'control.buzzer.error.no_local_address',
    })
  })

  it('never logs the Game PIN while starting', async () => {
    const backend = makeBackend()
    let started: Promise<unknown> = Promise.resolve()
    const log = captureLogs(() => {
      started = backend.start()
    })
    await started
    expect(log.messages.some((message) => message.includes('AAAAAA'))).toBe(false)
  })
})

describe('NetworkWatcher', () => {
  it('logs the network once, then only changes', () => {
    const scheduler = testScheduler(fixedClock(0))
    let addresses = [{ interface: 'en0', ip: '192.168.1.10' }]
    const watcher = new NetworkWatcher({
      addresses: () => addresses,
      scheduler,
      logger: AppLogger.network,
    })
    const log = captureLogs(() => {
      watcher.start()
      scheduler.advance(NETWORK_POLL_MS)
      addresses = []
      scheduler.advance(NETWORK_POLL_MS)
      watcher.stop()
      scheduler.advance(NETWORK_POLL_MS * 3)
    })
    expect(log.messages).toEqual([
      'Network: en0 192.168.1.10',
      'Network changed: en0 192.168.1.10 → unavailable',
    ])
    expect(scheduler.pendingCount()).toBe(0)
  })
})

describe('disconnectReasonNode', () => {
  it('describes socket errors with their code', () => {
    const reset = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })
    expect(describeNodeError(reset)).toBe('read ECONNRESET (ECONNRESET)')
    const listen = Object.assign(
      new Error('listen EADDRINUSE: address already in use (EADDRINUSE)'),
      {
        code: 'EADDRINUSE',
      },
    )
    expect(describeNodeError(listen)).toBe('listen EADDRINUSE: address already in use (EADDRINUSE)')
    expect(describeNodeError('boom')).toBe('boom')
  })

  it('normalizes remote addresses', () => {
    expect(remoteKey('::ffff:192.168.1.10')).toBe('192.168.1.10')
    expect(remoteKey('fe80::1%en0')).toBe('fe80::1')
    expect(remoteKey(undefined)).toBe('unknown')
  })
})
