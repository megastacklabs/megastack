import { Stack } from "expo-router"
import { fontFamily } from "@/lib/fonts"
import { useI18n } from "@/lib/i18n"

// The screen a signed-out person lands on. Without it the router picks one of the screens below by itself.
export const unstable_settings = { anchor: "sign-in" }

export default function AuthLayout() {
  const { t, rtl } = useI18n()
  return (
    <Stack screenOptions={{ headerTitleAlign: "center", headerTitleStyle: { fontFamily: fontFamily(rtl, true) } }}>
      <Stack.Screen name="sign-in" options={{ title: t("auth.signIn.title") }} />
      <Stack.Screen name="sign-up" options={{ title: t("auth.signUp.title") }} />
      {/* @feature social */}
      <Stack.Screen name="verify" options={{ title: t("auth.verify.pageTitle") }} />
      {/* @end */}
    </Stack>
  )
}
