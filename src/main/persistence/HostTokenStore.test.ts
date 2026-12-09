import { mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { captureLogsAsync } from '../../core/logging/captureLogs'
import {
  HOST_TOKEN_FILE_NAME,
  InMemoryHostTokenStore,
  isKeystoreBacked,
  SafeStorageHostTokenStore,
  type TokenCipher,
} from './HostTokenStore'

/** Reversible "encryption" that makes the plaintext unreadable in the file. */
function fakeCipher(available = true): TokenCipher {
  return {
    isAvailable: () => Promise.resolve(available),
    encrypt: (text) => Promise.resolve(Buffer.from(text, 'utf8').reverse()),
    decrypt: (data) =>
      Promise.resolve({
        text: Buffer.from(data).reverse().toString('utf8'),
        shouldReEncrypt: false,
      }),
  }
}

const tempDir = () => mkdtemp(path.join(tmpdir(), 'openpardy-token-'))

describe('SafeStorageHostTokenStore', () => {
  it('saves the token encrypted and reads it back after a restart', async () => {
    const baseDirectory = await tempDir()
    const store = await SafeStorageHostTokenStore.open({ baseDirectory, cipher: fakeCipher() })
    expect(store.token()).toBeUndefined()

    await store.setToken('  a-very-secret-token \n')
    expect(store.token()).toBe('a-very-secret-token')
    const file = await readFile(path.join(baseDirectory, HOST_TOKEN_FILE_NAME))
    expect(file.toString('utf8')).not.toContain('a-very-secret-token')

    const reopened = await SafeStorageHostTokenStore.open({
      baseDirectory,
      cipher: fakeCipher(),
    })
    expect(reopened.token()).toBe('a-very-secret-token')
  })

  it('removes the token when set to an empty one', async () => {
    const baseDirectory = await tempDir()
    const store = await SafeStorageHostTokenStore.open({ baseDirectory, cipher: fakeCipher() })
    await store.setToken('secret')
    await store.setToken('   ')
    expect(store.token()).toBeUndefined()
    expect(await readdir(baseDirectory)).toEqual([])
  })

  it('refuses to save without a keystore', async () => {
    const baseDirectory = await tempDir()
    const store = await SafeStorageHostTokenStore.open({
      baseDirectory,
      cipher: fakeCipher(false),
    })
    expect(store.canSave).toBe(false)
    await store.setToken('secret')
    expect(store.token()).toBeUndefined()
    expect(await readdir(baseDirectory)).toEqual([])
  })

  it('never logs the token', async () => {
    const baseDirectory = await tempDir()
    const log = await captureLogsAsync(async () => {
      const store = await SafeStorageHostTokenStore.open({
        baseDirectory,
        cipher: fakeCipher(),
      })
      await store.setToken('logged-secret-1234')
      await store.setToken('')
    })
    expect(log.messages.length).toBeGreaterThan(0)
    expect(log.messages.some((message) => message.includes('logged-secret-1234'))).toBe(false)
  })
})

describe('isKeystoreBacked', () => {
  it('refuses the fixed Linux key and accepts a keyring key', () => {
    expect(isKeystoreBacked('linux', Buffer.from('v10abc'))).toBe(false)
    expect(isKeystoreBacked('linux', Buffer.from('v11abc'))).toBe(true)
  })

  it('trusts the keystore on macOS and Windows', () => {
    expect(isKeystoreBacked('darwin', Buffer.from('v10abc'))).toBe(true)
    expect(isKeystoreBacked('win32', Buffer.from('v10abc'))).toBe(true)
  })
})

describe('InMemoryHostTokenStore', () => {
  it('trims and clears like the real store', async () => {
    const store = new InMemoryHostTokenStore()
    await store.setToken(' t ')
    expect(store.token()).toBe('t')
    await store.setToken('')
    expect(store.token()).toBeUndefined()
  })
})
