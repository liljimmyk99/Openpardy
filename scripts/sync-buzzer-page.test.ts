import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseVersionFile, sha256, VENDOR_DIRECTORY, versionFile } from './sync-buzzer-page'

const directory = join(import.meta.dirname, '..', VENDOR_DIRECTORY)

describe('sync-buzzer-page', () => {
  it('round-trips the VERSION file', () => {
    expect(parseVersionFile(versionFile('0.1.0', 'abc'))).toEqual({ tag: '0.1.0', sha256: 'abc' })
  })

  it('keeps the vendored page unchanged since it was synced', () => {
    const page = readFileSync(join(directory, 'buzzer.html'))
    const version = parseVersionFile(readFileSync(join(directory, 'VERSION'), 'utf8'))
    expect(sha256(page)).toBe(version.sha256)
  })

  // BuzzerWebPageTests: the page is there and builds its WebSocket URL from where it was
  // loaded, so the same file works on the built-in and the self-hosted server.
  it('is a page that connects to /ws on the host it was loaded from', () => {
    const page = readFileSync(join(directory, 'buzzer.html'), 'utf8')
    expect(page).toContain('<html')
    expect(page).toContain('location.protocol === "https:" ? "wss:" : "ws:"')
    expect(page).toContain('${location.host}/ws')
  })
})
