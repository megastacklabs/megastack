import type { ReactNode } from "react"
import { Picker } from "@expo/ui"
import { localeNames, locales, type Locale } from "@workspace/i18n"

export type LanguageRowInput = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string) => string
  /** The font of the row's text (Cairo in Arabic), from `nativeFontFamily()`. */
  textFont: { fontFamily?: string }
}

/** What the Settings tab puts into its "Language" `ListItem`. */
export type LanguageRow = {
  trailing?: ReactNode
  supporting?: ReactNode
  onPress?: () => void
}

/**
 * The language row of the Settings tab, each platform the way its own Settings app does it. The `ListItem` itself is
 * written in settings.tsx: a `FieldGroup.Section` styles a `ListItem` as its row only when it is a DIRECT child.
 *
 * iOS (this file): a SwiftUI menu picker at the end of the row.
 * Android (language-row.android.tsx, picked by Metro by itself): the current language under the row's name, and
 * Material 3's single-choice menu (highlight + check mark) on a tap.
 */
export function useLanguageRow({ locale, setLocale, t }: LanguageRowInput): LanguageRow {
  return {
    trailing: (
      <Picker selectedValue={locale} onValueChange={setLocale} accessibilityLabel={t("common.language")}>
        {locales.map((each) => (
          <Picker.Item key={each} label={localeNames[each] ?? each} value={each} />
        ))}
      </Picker>
    ),
  }
}
