import en from '../../../locales/en.json'

export type Catalog = Readonly<Record<string, string>>
export type TranslationKey = keyof typeof en
export type TranslationArg = string | number

/**
 * Builds a `t(key, args)` over a catalog. `{0}`, `{1}`, … in a string are replaced by the
 * matching argument; a placeholder without an argument is left as is. A missing key returns
 * the key, so a gap shows up on screen instead of crashing.
 */
export function createTranslator<C extends Catalog>(catalog: C) {
  return (key: keyof C & string, args: readonly TranslationArg[] = []): string => {
    const template = catalog[key]
    if (template === undefined) return key
    return template.replace(/\{(\d+)\}/g, (placeholder, index: string) => {
      const arg = args[Number(index)]
      return arg === undefined ? placeholder : String(arg)
    })
  }
}

/** Reads user-facing text from locales/en.json. */
export const t: (key: TranslationKey, args?: readonly TranslationArg[]) => string =
  createTranslator(en)
