import en from "./messages/en.json"
// @feature i18n
import ar from "./messages/ar.json"
import tr from "./messages/tr.json"
// @end
import type { Locale } from "./config"

export * from "./config"

/** The shape of every language file: English is the source of truth, so a missing key in another language is a type error. */
export type Messages = typeof en

// Static imports, not a template-literal import: Metro (the mobile bundler) cannot resolve a computed path.
const catalogues: Record<Locale, Messages> = {
  en,
  // @feature i18n
  ar,
  tr,
  // @end
}

export function loadMessages(locale: Locale): Messages {
  return catalogues[locale] ?? en
}
