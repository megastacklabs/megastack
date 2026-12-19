// What `t()` does on the phone: the same message syntax as the web, plurals included (use-intl is the core of next-intl).
// Hermes, React Native's engine, has no Intl.PluralRules (seen on Android, Expo SDK 58): the polyfill adds it where it
// is missing. EVERY language of the app needs its data line here.
import "@formatjs/intl-pluralrules/polyfill.js"
import "@formatjs/intl-pluralrules/locale-data/en.js"
// @feature i18n
import "@formatjs/intl-pluralrules/locale-data/ar.js"
import "@formatjs/intl-pluralrules/locale-data/tr.js"
// @end
import { createTranslator, type AbstractIntlMessages } from "use-intl/core"

export type Values = Record<string, string | number>

/** Keys are not type-checked: a wrong one shows the key itself on screen (and the library logs it). */
export function translator(locale: string, messages: AbstractIntlMessages) {
  return createTranslator({ locale, messages }) as unknown as (key: string, values?: Values) => string
}
