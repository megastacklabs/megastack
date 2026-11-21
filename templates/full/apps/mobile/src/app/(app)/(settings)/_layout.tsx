import { Stack } from "expo-router"
import { headerOptions } from "@/components/ui"
import { useI18n } from "@/lib/i18n"

/** The Settings tab's own Stack: it draws the header. */
export default function SettingsStack() {
  const { t, rtl } = useI18n()
  return (
    <Stack screenOptions={headerOptions(rtl)}>
      <Stack.Screen name="settings" options={{ title: t("mobile.settings") }} />
    </Stack>
  )
}
