/**
 * Imports Macpardy's `Localizable.xcstrings` into `locales/en.json` (PORTING.md §6.6).
 *
 *   node --experimental-strip-types scripts/import-xcstrings.ts ../Macpardy/Macpardy/Localizable.xcstrings
 *
 * Keys keep their Macpardy names minus the Swift format suffix (`"launch.resume.detail %@ %lld"`
 * → `launch.resume.detail`), with `macpardy` → `openpardy` (AGENTS.md › Naming). Values use
 * `{0}`, `{1}` placeholders. Keys already in en.json win, so text adapted for Openpardy stays.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

interface StringUnit {
  value: string
}
interface Localization {
  stringUnit?: StringUnit
  variations?: { plural?: Record<string, { stringUnit: StringUnit }> }
}
export interface XcStrings {
  strings: Record<string, { localizations?: { en?: Localization } }>
}

/**
 * Catalog entries whose key is literal SwiftUI text (no English value), and the scoped key each
 * becomes. Literals not listed here are not used by Openpardy's views and are skipped.
 */
export const LITERAL_KEYS: Readonly<Record<string, { key: string; value: string }>> = {
  Scores: { key: 'control.score.group_title', value: 'Scores' },
  Control: { key: 'window.control.title', value: 'Control' },
  Display: { key: 'window.display.title', value: 'Display' },
  $: { key: 'common.dollar_sign', value: '$' },
  '$%lld': { key: 'common.dollars', value: '${0}' },
}

/** `launch.resume.detail %@ %lld` → `launch.resume.detail`; `final_macpardy` → `final_openpardy`. */
export function convertKey(key: string): string {
  return key
    .replace(/ %.*$/, '')
    .replace(/macpardy/g, 'openpardy')
    .replace(/Macpardy/g, 'Openpardy')
}

/** Swift format specifiers → `{n}`; brand names → Openpardy, keeping case. */
export function convertValue(value: string): string {
  let next = 0
  const converted = value.replace(/%(?:(\d+)\$)?(?:@|lld|ld|d)/g, (_match, position?: string) => {
    const index = position === undefined ? next++ : Number(position) - 1
    return `{${index}}`
  })
  return converted
    .replace(/%%/g, '%')
    .replace(/MACPARDY/g, 'OPENPARDY')
    .replace(/Macpardy/g, 'Openpardy')
    .replace(/macpardy/g, 'openpardy')
}

/** Converts a catalog to flat en.json entries. Plurals become `<key>.one` / `<key>.other`. */
export function convertCatalog(catalog: XcStrings): Record<string, string> {
  const out: Record<string, string> = {}
  const add = (key: string, value: string) => {
    if (key in out && out[key] !== value) throw new Error(`Two catalog entries map to “${key}”.`)
    out[key] = value
  }
  for (const [rawKey, entry] of Object.entries(catalog.strings)) {
    const localization = entry.localizations?.en
    const literal = LITERAL_KEYS[rawKey]
    if (localization === undefined) {
      if (literal !== undefined) add(literal.key, literal.value)
      continue
    }
    const key = convertKey(rawKey)
    const plural = localization.variations?.plural
    if (plural !== undefined) {
      for (const [form, unit] of Object.entries(plural)) {
        add(`${key}.${form}`, convertValue(unit.stringUnit.value))
      }
    } else if (localization.stringUnit !== undefined) {
      add(key, convertValue(localization.stringUnit.value))
    }
  }
  return out
}

/** Existing en.json entries win; the result is sorted by key. */
export function mergeCatalogs(
  existing: Readonly<Record<string, string>>,
  imported: Readonly<Record<string, string>>,
): Record<string, string> {
  const merged: Record<string, string> = { ...imported, ...existing }
  return Object.fromEntries(Object.entries(merged).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

function main(argv: readonly string[]): void {
  const source = argv[0]
  if (source === undefined) {
    console.error('Usage: import-xcstrings.ts <path to Localizable.xcstrings>')
    process.exit(1)
  }
  const target = fileURLToPath(new URL('../locales/en.json', import.meta.url))
  const catalog = JSON.parse(readFileSync(source, 'utf8')) as XcStrings
  const existing = JSON.parse(readFileSync(target, 'utf8')) as Record<string, string>
  const merged = mergeCatalogs(existing, convertCatalog(catalog))
  writeFileSync(target, `${JSON.stringify(merged, null, 2)}\n`)
  console.log(`Wrote ${Object.keys(merged).length} strings to ${target}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
