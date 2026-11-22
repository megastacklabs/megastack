import { Platform } from "react-native"
import { Button, FieldGroup, Host, Text } from "@expo/ui"
import { font } from "@expo/ui/swift-ui/modifiers"
import { useQueryClient } from "@tanstack/react-query"
// @feature i18n
import { ListItem } from "@expo/ui"
import { useLanguageRow } from "@/components/language-row"
// @end
import { authClient } from "@/lib/auth-client"
import { nativeFontFamily } from "@/lib/fonts"
import { useI18n } from "@/lib/i18n"

/**
 * The Settings tab, drawn with `@expo/ui`: SwiftUI's own grouped form on iOS, Jetpack Compose on Android (the
 * "universal" components, which also run in Expo Go). Every `@expo/ui` tree sits inside a `Host`.
 * `FieldGroup` is a grouped list like the phone's own Settings; it is for short, fixed lists, not for data.
 */
export default function Settings() {
  const { t, rtl } = useI18n()
  // @feature i18n
  const { locale, setLocale, needsRestart } = useI18n()
  // @end
  const family = nativeFontFamily(rtl)
  const textFont = family ? { fontFamily: family } : {}
  // @feature i18n
  const language = useLanguageRow({ locale, setLocale, t, textFont })
  // @end
  const queryClient = useQueryClient()

  async function signOut() {
    await authClient.signOut()
    // The next person on this phone must not see this person's list.
    queryClient.clear()
  }

  return (
    <Host style={{ flex: 1 }}>
      {/* iOS: the font set on the form reaches every row, also the ones we do not write (the picker's value). */}
      <FieldGroup modifiers={Platform.OS === "ios" && family ? [font({ family, textStyle: "body" })] : undefined}>
        {/* @feature i18n */}
        <FieldGroup.Section>
          {/* iOS: a menu picker in the row; Android: the row opens Material's single-choice menu (components/language-row). */}
          <ListItem onPress={language.onPress} trailing={language.trailing} supportingText={language.supporting}>
            <Text textStyle={textFont}>{t("common.language")}</Text>
          </ListItem>
          {/* Arabic mirrors the whole app, which React Native and iOS apply only when the app starts again. */}
          {needsRestart ? (
            <FieldGroup.SectionFooter>
              <Text textStyle={textFont}>{t("mobile.restartHint")}</Text>
            </FieldGroup.SectionFooter>
          ) : null}
        </FieldGroup.Section>
        {/* @end */}
        <FieldGroup.Section>
          <Button variant="text" onPress={signOut}>
            <Text textStyle={{ ...textFont, color: "#b91c1c" }}>{t("dashboard.signOut")}</Text>
          </Button>
        </FieldGroup.Section>
      </FieldGroup>
    </Host>
  )
}
