/** The languages of the app. English is always there; the "Languages and RTL" feature adds Arabic. */
export const locales = [
  "en",
  // @feature i18n
  "ar",
  // @end
] as const
export type Locale = (typeof locales)[number]

export const defaultLocale: Locale = "en"

const RTL_LOCALES: readonly string[] = ["ar"]

/** Right-to-left languages draw the whole page mirrored (`<html dir="rtl">`). */
export function isRTL(locale: string): boolean {
  return RTL_LOCALES.includes(locale)
}

/** Each language's name in ITSELF, for a switcher. Never translate these. */
export const localeNames: Record<string, string> = {
  en: "English",
  ar: "العربية",
}

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value)
}
