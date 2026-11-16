import { createContext, useContext, useMemo, useState, type ReactNode } from "react"
import { I18nManager } from "react-native"
import * as SecureStore from "expo-secure-store"
import { defaultLocale, isLocale, isRTL, loadMessages, type Locale } from "@workspace/i18n"

/**
 * Languages on the phone. The words are NOT in this app: they are the same JSON files the web app uses
 * (packages/i18n/src/messages), so a sentence is translated once.
 *
 *   const { t, rtl, locale, setLocale } = useI18n()
 *   t("auth.signIn.title")                       -> "Sign in"
 *   t("auth.verify.sent", { length: 6, email })  -> "We sent a 6-digit code to ..."
 *
 * Right-to-left: React Native's own switch (`I18nManager.forceRTL`) needs an app restart and does not work in
 * Expo Go. This app mirrors itself instead: `Screen` (components/ui.tsx) sets the `direction` style, which flips every
 * row inside it at once. So the native switch is turned OFF here, or a phone set to Arabic would mirror twice.
 * In styles, write `marginStart` / `paddingEnd`, never left / right.
 */
I18nManager.allowRTL(false)

const STORAGE_KEY = "megastack.locale"

type Values = Record<string, string | number>
type I18n = {
  locale: Locale
  rtl: boolean
  /** The sentence at a dotted path of the message file; `{name}` parts are filled from `values`. */
  t: (key: string, values?: Values) => string
  setLocale: (locale: Locale) => void
}

/** The language chosen last time, else the phone's language when the app has it, else English. */
function firstLocale(): Locale {
  const saved = SecureStore.getItem(STORAGE_KEY)
  if (saved && isLocale(saved)) return saved
  const device = Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0] ?? ""
  return isLocale(device) ? device : defaultLocale
}

// ponytail: keys are plain strings (not type-checked) and plural forms ("{count, plural, ...}") are not understood.
// A wrong key shows the key itself on screen. Move to i18next when the app needs plurals.
function translate(messages: unknown, key: string, values: Values = {}): string {
  const text = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages)
  if (typeof text !== "string") return key
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole))
}

const I18nContext = createContext<I18n | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState(firstLocale)
  const value = useMemo<I18n>(() => {
    const messages = loadMessages(locale)
    return {
      locale,
      rtl: isRTL(locale),
      t: (key, values) => translate(messages, key, values),
      setLocale: (next) => {
        SecureStore.setItem(STORAGE_KEY, next)
        setLocaleState(next)
      },
    }
  }, [locale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18n {
  const value = useContext(I18nContext)
  if (!value) throw new Error("useI18n needs <I18nProvider> above it (see app/_layout.tsx)")
  return value
}
