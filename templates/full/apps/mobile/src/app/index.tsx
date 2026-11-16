import { Redirect } from "expo-router"
import { authClient } from "@/lib/auth-client"

/**
 * "/" itself: it only sends the person on. It must exist and must NOT be protected: when a sign-in or a sign-out
 * removes the screen the person is on, the router falls back to "/", and without this file that is an
 * "Unmatched Route" error screen.
 */
export default function Index() {
  const { data: session } = authClient.useSession()
  return <Redirect href={session ? "/todos" : "/sign-in"} />
}
