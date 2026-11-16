import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState } from "react"
import { useFonts } from "expo-font"
import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { authClient } from "@/lib/auth-client"
import { fontAssets, fontFamily } from "@/lib/fonts"
import { I18nProvider, useI18n } from "@/lib/i18n"

/**
 * The root of the app: the providers, then the screens.
 *
 * Expo Router is file-based, like the Next.js App Router: every file in src/app is a screen and its path is its
 * address. A folder in (parentheses) is a GROUP: it organises files without adding anything to the address.
 *
 *   src/app/index.tsx             "/"          sends the person to the todos or to sign-in
 *   src/app/(app)/todos.tsx       "/todos"     the todos, only for a signed-in person
 *   src/app/(auth)/sign-in.tsx    "/sign-in"   the screens of a signed-out person (their own Stack: (auth)/_layout.tsx)
 */
const queryClient = new QueryClient()

export default function RootLayout() {
  const [fontsLoaded] = useFonts(fontAssets)
  // Nothing is drawn before the fonts are there, or the first screen would flash in the phone's own font.
  if (!fontsLoaded) return null
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <StatusBar style="dark" />
        <Screens />
      </I18nProvider>
    </QueryClientProvider>
  )
}

/**
 * The gate. A `Stack.Protected` group only EXISTS while its guard is true, so signing in or out moves the person to
 * the right screen by itself: there is no navigation code for it anywhere.
 */
function Screens() {
  const { t, rtl } = useI18n()
  const { data: session, isPending } = authClient.useSession()
  // Wait for the FIRST answer only. The session is asked for again after every sign-in and sign-up: drawing nothing
  // then would throw the whole Stack away, and the person would land back on the first screen in the middle of a flow.
  const [ready, setReady] = useState(false)
  if (!isPending && !ready) setReady(true)
  if (!ready) return null
  return (
    <Stack screenOptions={{ headerTitleAlign: "center", headerTitleStyle: { fontFamily: fontFamily(rtl, true) } }}>
      {/* Never protected: the router's fallback, see app/index.tsx. */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)/todos" options={{ title: t("todos.title") }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  )
}
