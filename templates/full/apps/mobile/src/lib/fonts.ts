// Imported by SUBPATH (".../400Regular"), not from the package root: the root pulls every weight's file into the app.
// @feature i18n
import { Platform } from "react-native"
// @end
import { Roboto_400Regular } from "@expo-google-fonts/roboto/400Regular"
import { Roboto_700Bold } from "@expo-google-fonts/roboto/700Bold"
// @feature i18n
import { Cairo_400Regular } from "@expo-google-fonts/cairo/400Regular"
import { Cairo_700Bold } from "@expo-google-fonts/cairo/700Bold"
// @end

/** Handed to `useFonts()` in the root layout. Every family loads up front, so switching language is instant. */
export const fontAssets = {
  Roboto_400Regular,
  Roboto_700Bold,
  // @feature i18n
  Cairo_400Regular,
  Cairo_700Bold,
  // @end
}

/**
 * The font for a piece of text. ALWAYS use this instead of `fontWeight`: with a custom font, Android ignores
 * `fontWeight: "700"` and draws the regular weight. Each weight is its own family name and must be asked for by name.
 */
export function fontFamily(rtl: boolean, bold = false): string {
  // @feature i18n
  // Right-to-left languages (Arabic) are drawn in Cairo.
  if (rtl) return bold ? "Cairo_700Bold" : "Cairo_400Regular"
  // @end
  return bold ? "Roboto_700Bold" : "Roboto_400Regular"
}

/**
 * The font for native controls from `@expo/ui` (SwiftUI on iPhone, Jetpack Compose on Android). SwiftUI wants the
 * font's own PostScript name ("Cairo-Regular"), not the name expo-font gives it ("Cairo_400Regular"); Android takes the
 * latter. `undefined` = the phone's own font: English native rows look like the phone's own Settings.
 */
export function nativeFontFamily(rtl: boolean, bold = false): string | undefined {
  // @feature i18n
  if (rtl) return Platform.OS === "ios" ? (bold ? "Cairo-Bold" : "Cairo-Regular") : fontFamily(rtl, bold)
  // @end
  return undefined
}
