// Imported by SUBPATH (".../400Regular"), not from the package root: the root pulls every weight's file into the app.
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
