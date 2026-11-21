import { createContext, useContext, useMemo, useState, type ReactNode } from "react"
import { I18nManager, Platform, Settings } from "react-native"
import Constants, { ExecutionEnvironment } from "expo-constants"
import * as SecureStore from "expo-secure-store"
import { defaultLocale, isLocale, isRTL, loadMessages, type Locale } from "@workspace/i18n"

/**
 * Languages on the phone. The words are NOT in this app: they are the same JSON files the web app uses
 * (packages/i18n/src/messages), so a sentence is translated once.
 *
 *   const { t, rtl, locale, setLocale, needsRestart } = useI18n()
 *   t("auth.signIn.title")                       -> "Sign in"
 *   t("auth.verify.sent", { length: 6, email })  -> "We sent a 6-digit code to ..."
 *
 * RIGHT-TO-LEFT, the React Native way (Expo's localization guide). Two switches, both read when the app STARTS:
 *   - `I18nManager.forceRTL` mirrors everything React Native draws (rows, margins, text alignment);
 *   - on iOS, the app's own language (`AppleLanguages`, one of the languages app.json declares in
 *     `CFBundleLocalizations`) mirrors what iOS draws itself: the tab bar, the headers, the back button, the swipe back.
 * So a change of direction needs the app to be closed and opened again: `needsRestart` is true until then (the
 * Settings tab says so). The words change at once. Neither switch works in Expo Go (it resets them): see Arabic in a
 * development build (`pnpm --filter ./apps/mobile ios`). In styles, write `marginStart` / `paddingEnd`, never left / right.
 */
function applyDirection(locale: Locale) {
  I18nManager.allowRTL(true)
  I18nManager.forceRTL(isRTL(locale))
  // Expo Go is one app shared by every project: its own language is left alone.
  if (Platform.OS === "ios" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) {
    Settings.set({ AppleLanguages: [locale] })
  }
}

const STORAGE_KEY = "megastack.locale"

type Values = Record<string, string | number>
type I18n = {
  locale: Locale
  /** The language reads right to left: pick the font with it. The LAYOUT follows `I18nManager` (see above). */
  rtl: boolean
  /** The language changed direction and the app has not been reopened yet. */
  needsRestart: boolean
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

const initialLocale = firstLocale()
applyDirection(initialLocale)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState(initialLocale)
  const value = useMemo<I18n>(() => {
    const messages = loadMessages(locale)
    return {
      locale,
      rtl: isRTL(locale),
      needsRestart: I18nManager.isRTL !== isRTL(locale),
      t: (key, values) => translate(messages, key, values),
      setLocale: (next) => {
        // Saved first: the restart that a change of direction needs must find it.
        SecureStore.setItem(STORAGE_KEY, next)
        applyDirection(next)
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
