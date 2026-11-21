import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState } from "react"
import { useFonts } from "expo-font"
import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { authClient } from "@/lib/auth-client"
import { fontAssets } from "@/lib/fonts"
import { I18nProvider } from "@/lib/i18n"

/**
 * The root of the app: the providers, then the screens.
 *
 * Expo Router is file-based, like the Next.js App Router: every file in src/app is a screen and its path is its
 * address. A folder in (parentheses) is a GROUP: it organises files without adding anything to the address.
 *
 *   src/app/index.tsx                    "/"          sends the person to the todos or to sign-in
 *   src/app/(app)/_layout.tsx                         the bottom tab bar of a signed-in person
 *   src/app/(app)/(todos)/todos.tsx      "/todos"     the Todos tab (each tab has its own Stack for its header)
 *   src/app/(app)/(settings)/settings.tsx "/settings" the Settings tab: language, sign out
 *   src/app/(auth)/sign-in.tsx           "/sign-in"   the screens of a signed-out person (their own Stack: (auth)/_layout.tsx)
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
  const { data: session, isPending } = authClient.useSession()
  // Wait for the FIRST answer only. The session is asked for again after every sign-in and sign-up: drawing nothing
  // then would throw the whole Stack away, and the person would land back on the first screen in the middle of a flow.
  const [ready, setReady] = useState(false)
  if (!isPending && !ready) setReady(true)
  if (!ready) return null
  // No headers at this level: the tabs and the signed-out screens have their own Stacks.
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Never protected: the router's fallback, see app/index.tsx. */}
      <Stack.Screen name="index" />
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  )
}
