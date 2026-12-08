import en from '../../../locales/en.json'
import { createTranslator, type Translate } from '../../core/i18n/translator'

export {
  createTranslator,
  type Catalog,
  type TranslationArg,
  type TranslationKey,
} from '../../core/i18n/translator'

/** Reads user-facing text from locales/en.json. */
export const t: Translate = createTranslator(en)
