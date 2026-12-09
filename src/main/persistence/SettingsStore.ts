// The settings file (PORTING.md D7): one `settings.json` in `baseDirectory` holding Macpardy's
// dotted keys (`settings.game.questionTimerSeconds`, …). Values are kept in memory, read
// synchronously, and written atomically through a queue. Clamps and defaults live in
// core/settings/appSettings.ts; this only stores. A file that can't be read starts empty.

import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  buzzerSettings,
  displaySettings,
  gameSettings,
  soundSettings,
  type BuzzerSettings,
  type DisplaySettings,
  type GameSettings,
  type SoundSettings,
  type SettingsReader,
} from '../../core/settings/appSettings'
import { AppLogger } from '../logging/AppLogger'
import { SerialQueue } from '../util/SerialQueue'

export const SETTINGS_FILE_NAME = 'settings.json'

type SettingValue = string | number | boolean

const isSettingValue = (value: unknown): value is SettingValue =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'

export class SettingsStore {
  private readonly queue = new SerialQueue()
  private readonly listeners = new Set<(key: string) => void>()

  private constructor(
    private readonly directory: string,
    private readonly values: Map<string, SettingValue>,
  ) {}

  /** Reads the settings file in `baseDirectory` (`userData` in the app, a temp dir in tests). */
  static async open(options: { readonly baseDirectory: string }): Promise<SettingsStore> {
    const values = new Map<string, SettingValue>()
    const file = path.join(options.baseDirectory, SETTINGS_FILE_NAME)
    try {
      const parsed: unknown = JSON.parse(await readFile(file, 'utf8'))
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        for (const [key, value] of Object.entries(parsed)) {
          if (isSettingValue(value)) values.set(key, value)
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        AppLogger.database.error(
          `Settings file unreadable, using defaults: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    return new SettingsStore(options.baseDirectory, values)
  }

  get(key: string): SettingValue | undefined {
    return this.values.get(key)
  }

  /** A reader for the core settings helpers. */
  readonly read: SettingsReader = (key) => this.values.get(key)

  /** The game rules' view of the settings, read on every use. */
  gameSettings(): GameSettings {
    return gameSettings(this.read)
  }

  /** The buzzer settings, read on every use. */
  buzzerSettings(): BuzzerSettings {
    return buzzerSettings(this.read)
  }

  /** The Display settings, read on every use. */
  displaySettings(): DisplaySettings {
    return displaySettings(this.read)
  }

  /** The sound switches, read on every use. */
  soundSettings(): SoundSettings {
    return soundSettings(this.read)
  }

  /** Calls `listener` with the key of every value that changes. Returns an unsubscribe. */
  onChange(listener: (key: string) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Stores a value and writes the file; resolves once written. */
  set(key: string, value: SettingValue): Promise<void> {
    if (this.values.get(key) === value) return Promise.resolve()
    this.values.set(key, value)
    // Setting changes are logged by key; values are numbers, flags or team names.
    AppLogger.database.debug(`state: Setting ${key} changed`)
    for (const listener of this.listeners) listener(key)
    const text = `${JSON.stringify(Object.fromEntries(this.values), null, 2)}\n`
    return this.queue.run(async () => {
      await mkdir(this.directory, { recursive: true })
      const temp = path.join(this.directory, `${randomUUID()}.tmp`)
      await writeFile(temp, text)
      await rename(temp, path.join(this.directory, SETTINGS_FILE_NAME))
    })
  }
}
