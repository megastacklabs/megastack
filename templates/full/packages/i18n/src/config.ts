/** The languages of the app. English is always there; the "Languages and RTL" feature adds Arabic and Turkish. */
export const locales = [
  "en",
  // @feature i18n
  "ar",
  "tr",
  // @end
] as const
export type Locale = (typeof locales)[number]

export const defaultLocale: Locale = "en"

/** The time zone every date and time on the site is shown in. Change it to where your people are. */
export const timeZone = "Europe/Istanbul"

const RTL_LOCALES: readonly string[] = ["ar"]

/** Right-to-left languages draw the whole page mirrored (`<html dir="rtl">`). */
export function isRTL(locale: string): boolean {
  return RTL_LOCALES.includes(locale)
}

/** Each language's name in ITSELF, for a switcher. Never translate these. */
export const localeNames: Record<string, string> = {
  en: "English",
  ar: "العربية",
  tr: "Türkçe",
}

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value)
}
