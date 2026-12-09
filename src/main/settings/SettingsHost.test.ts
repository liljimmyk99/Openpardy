import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { captureLogsAsync } from '../../core/logging/captureLogs'
import type { SettingsView } from '../../shared/ipc'
import { AppLogger } from '../logging/AppLogger'
import { InMemoryHostTokenStore } from '../persistence/HostTokenStore'
import { SettingsStore } from '../persistence/SettingsStore'
import { SettingsHost } from './SettingsHost'

async function setup() {
  const settings = await SettingsStore.open({
    baseDirectory: await mkdtemp(path.join(tmpdir(), 'openpardy-settings-')),
  })
  const tokenStore = new InMemoryHostTokenStore()
  const host = new SettingsHost({ settings, tokenStore, log: AppLogger.control })
  const views: SettingsView[] = []
  host.subscribe((view) => views.push(view))
  return { settings, tokenStore, host, views }
}

describe('SettingsHost', () => {
  it('starts from the defaults', async () => {
    const { host } = await setup()
    expect(host.view().buzzers).toEqual({
      enabled: true,
      port: 8472,
      portRange: { min: 1024, max: 65535 },
      serverMode: 'builtIn',
      externalServerURL: '',
      externalServerURLValid: false,
      hasSavedToken: false,
      canSaveToken: true,
    })
  })

  it('clamps the port and tells subscribers', async () => {
    const { host, views } = await setup()
    await host.dispatch({ type: 'setBuzzerPort', port: 80 })
    expect(host.view().buzzers.port).toBe(1024)
    expect(views.at(-1)?.buzzers.port).toBe(1024)
  })

  it('stores the trimmed address and whether it is usable', async () => {
    const { host } = await setup()
    await host.dispatch({ type: 'setExternalServerURL', url: '  http://buzz.example.org ' })
    expect(host.view().buzzers).toMatchObject({
      externalServerURL: 'http://buzz.example.org',
      externalServerURLValid: false,
    })
    await host.dispatch({ type: 'setExternalServerURL', url: 'buzz.example.org' })
    expect(host.view().buzzers.externalServerURLValid).toBe(true)
  })

  it('saves and removes the token without ever putting it in the view', async () => {
    const { host, tokenStore, views } = await setup()
    await host.dispatch({ type: 'setHostToken', token: 'view-secret-token' })
    expect(tokenStore.token()).toBe('view-secret-token')
    expect(host.view().buzzers.hasSavedToken).toBe(true)
    expect(JSON.stringify(views)).not.toContain('view-secret-token')
    await host.dispatch({ type: 'removeHostToken' })
    expect(host.view().buzzers.hasSavedToken).toBe(false)
  })

  // Port of AppSettingsTests.testSettingsChangeLogShowsTheHostButNeverTheToken.
  it('logs the server host and mode but never the token or the address path', async () => {
    const { host } = await setup()
    const log = await captureLogsAsync(async () => {
      await host.dispatch({ type: 'setBuzzerServerMode', mode: 'external' })
      await host.dispatch({
        type: 'setExternalServerURL',
        url: 'https://buzz.example.org/secret-path',
      })
      await host.dispatch({ type: 'setHostToken', token: 'a-very-secret-token' })
    })
    expect(log.messages).toContain("state: AppSettings.buzzerServerMode: 'builtIn' → 'external'")
    expect(log.messages).toContain(
      "state: AppSettings.externalServerHost: 'none' → 'buzz.example.org'",
    )
    expect(log.messages.some((message) => message.includes('secret'))).toBe(false)
  })
})
