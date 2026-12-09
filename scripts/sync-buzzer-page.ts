/**
 * Vendors the phone page `buzzer.html` from a Macpardy-Buzzer-Server checkout at a tag
 * (PORTING.md D5), so the built-in server serves exactly what the self-hosted one does.
 *
 *   node --experimental-strip-types scripts/sync-buzzer-page.ts ../Macpardy-Buzzer-Server 0.1.0
 *
 * Reads the file with `git show <tag>:<path>` (no network), writes it to
 * `resources/buzzer/buzzer.html` unchanged and records the tag and its SHA-256 in
 * `resources/buzzer/VERSION`. Never edit the page by hand: changes go upstream first.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PAGE_PATH_IN_SERVER = 'Sources/BuzzerWebPage/Resources/buzzer.html'
export const VENDOR_DIRECTORY = 'resources/buzzer'

export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/** The `VERSION` file: which tag the page came from and its checksum. */
export function versionFile(tag: string, checksum: string): string {
  return [
    '# buzzer.html vendored from Macpardy-Buzzer-Server by scripts/sync-buzzer-page.ts.',
    '# Do not edit buzzer.html by hand.',
    `tag=${tag}`,
    `sha256=${checksum}`,
    '',
  ].join('\n')
}

/** Reads `tag` and `sha256` back from a `VERSION` file. */
export function parseVersionFile(text: string): { tag: string; sha256: string } {
  const values = new Map<string, string>()
  for (const line of text.split('\n')) {
    if (line.startsWith('#')) continue
    const separator = line.indexOf('=')
    if (separator > 0) values.set(line.slice(0, separator).trim(), line.slice(separator + 1).trim())
  }
  const tag = values.get('tag')
  const checksum = values.get('sha256')
  if (tag === undefined || checksum === undefined) throw new Error('VERSION needs tag and sha256.')
  return { tag, sha256: checksum }
}

function main(): void {
  const [serverCheckout, tag] = process.argv.slice(2)
  if (serverCheckout === undefined || tag === undefined) {
    console.error('Usage: sync-buzzer-page.ts <path-to-Macpardy-Buzzer-Server> <tag>')
    process.exit(1)
  }
  const page = execFileSync('git', ['-C', serverCheckout, 'show', `${tag}:${PAGE_PATH_IN_SERVER}`])
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
  const directory = join(root, VENDOR_DIRECTORY)
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'buzzer.html'), page)
  const checksum = sha256(page)
  writeFileSync(join(directory, 'VERSION'), versionFile(tag, checksum))
  console.log(`buzzer.html at ${tag} (${page.length} bytes, sha256 ${checksum})`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
