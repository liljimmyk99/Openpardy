import en from '../../locales/en.json'
import { createTranslator, type Translate } from '../core/i18n/translator'

/** User-facing text for main-process code (dialogs, menus, load errors). English only for now. */
export const t: Translate = createTranslator(en)
