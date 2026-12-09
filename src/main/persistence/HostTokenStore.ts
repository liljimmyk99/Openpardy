// Where the self-hosted buzzer server's host token is kept (Macpardy `HostTokenStore`): encrypted
// with Electron's `safeStorage` (Keychain on macOS, DPAPI on Windows, the Secret Service or
// KWallet on Linux) in its own file, never in settings.json. The token is never logged and never
// sent to a window: windows only learn whether one is saved.
//
// Linux without a keyring falls back to a fixed key (`basic_text`), which isn't real
// encryption. The store refuses to save there, and Settings explains why.

import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { AppLogger } from '../logging/AppLogger'
import { SerialQueue } from '../util/SerialQueue'

export const HOST_TOKEN_FILE_NAME = 'buzzer-host-token.bin'

/**
 * Whether `safeStorage` really protects data here, judged from something it encrypted. On
 * Linux with no Secret Service or KWallet, Chromium encrypts with a fixed, public key and marks
 * the bytes `v10`; a keyring-backed key gives `v11`. (`getSelectedStorageBackend()` can't be
 * used: it describes the deprecated sync API, which says `basic_text` without a desktop session
 * even when the async API uses the keyring.)
 */
export function isKeystoreBacked(platform: NodeJS.Platform, encryptedProbe: Buffer): boolean {
  if (platform !== 'linux') return true
  return encryptedProbe.subarray(0, 3).toString('latin1') !== 'v10'
}

export interface HostTokenStore {
  /** The saved token, or undefined when none is set. */
  token(): string | undefined
  /** Whether a token can be saved on this computer (an OS keystore is available). */
  readonly canSave: boolean
  /** Saves the token (trimmed); an empty one removes it. Resolves once written. */
  setToken(token: string): Promise<void>
}

/** The parts of Electron's `safeStorage` the store uses, injected so tests need no keystore. */
export interface TokenCipher {
  /** True when strings can be encrypted with a real OS keystore. */
  isAvailable(): Promise<boolean>
  encrypt(text: string): Promise<Buffer>
  /** `shouldReEncrypt`: the key was rotated; save the token again with the new one. */
  decrypt(data: Buffer): Promise<{ readonly text: string; readonly shouldReEncrypt: boolean }>
}

/** A token encrypted with `safeStorage`, in `baseDirectory` (userData in the app). */
export class SafeStorageHostTokenStore implements HostTokenStore {
  readonly #queue = new SerialQueue()
  #token: string | undefined

  private constructor(
    private readonly directory: string,
    private readonly cipher: TokenCipher,
    token: string | undefined,
    /** Whether a token can be saved on this computer (an OS keystore is available). */
    readonly canSave: boolean,
  ) {
    this.#token = token
  }

  static async open(options: {
    readonly baseDirectory: string
    readonly cipher: TokenCipher
  }): Promise<SafeStorageHostTokenStore> {
    const file = path.join(options.baseDirectory, HOST_TOKEN_FILE_NAME)
    const canSave = await options.cipher.isAvailable().catch((error: unknown) => {
      AppLogger.buzzer.warning(`Host token keystore check failed: ${String(error)}`)
      return false
    })
    if (!canSave) AppLogger.buzzer.notice('Host token cannot be saved: no OS keystore available')
    let token: string | undefined
    let shouldReEncrypt = false
    try {
      const data = await readFile(file)
      if (canSave) {
        const decrypted = await options.cipher.decrypt(data)
        const text = decrypted.text.trim()
        token = text === '' ? undefined : text
        shouldReEncrypt = decrypted.shouldReEncrypt
      } else {
        AppLogger.buzzer.warning('Host token saved but no keystore is available to read it')
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        AppLogger.buzzer.error('Host token file unreadable; it is ignored')
      }
    }
    const store = new SafeStorageHostTokenStore(
      options.baseDirectory,
      options.cipher,
      token,
      canSave,
    )
    if (shouldReEncrypt && token !== undefined) await store.setToken(token)
    return store
  }

  token(): string | undefined {
    return this.#token
  }

  setToken(token: string): Promise<void> {
    const trimmed = token.trim()
    const file = path.join(this.directory, HOST_TOKEN_FILE_NAME)
    if (trimmed === '') {
      this.#token = undefined
      return this.#queue.run(async () => {
        await rm(file, { force: true })
        AppLogger.buzzer.info('Host token removed')
      })
    }
    if (!this.canSave) {
      AppLogger.buzzer.error('Host token not saved: no keystore is available on this computer')
      return Promise.resolve()
    }
    this.#token = trimmed
    return this.#queue.run(async () => {
      const data = await this.cipher.encrypt(trimmed)
      await mkdir(this.directory, { recursive: true })
      const temp = path.join(this.directory, `${randomUUID()}.tmp`)
      await writeFile(temp, data, { mode: 0o600 })
      await rename(temp, file)
      AppLogger.buzzer.info('Host token saved (encrypted)')
    })
  }
}

/** For tests. */
export class InMemoryHostTokenStore implements HostTokenStore {
  readonly canSave = true
  #token: string | undefined

  constructor(token?: string) {
    this.#token = token
  }

  token(): string | undefined {
    return this.#token
  }

  setToken(token: string): Promise<void> {
    const trimmed = token.trim()
    this.#token = trimmed === '' ? undefined : trimmed
    return Promise.resolve()
  }
}
