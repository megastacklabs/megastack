import { expoClient } from "@better-auth/expo/client"
import { createAuthClient } from "better-auth/react"
// @feature social
import { emailOTPClient } from "better-auth/client/plugins"
// @end
import * as SecureStore from "expo-secure-store"
import { API_URL } from "./base-url"

/** A phone has no browser cookies: the expo plugin keeps the session cookie in the phone's secure storage. */
export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    // `scheme` must match "scheme" in app.json AND the trusted origin in apps/api/src/lib/auth.ts.
    expoClient({ scheme: "megastack", storagePrefix: "megastack", storage: SecureStore }),
    // @feature social
    // The 6-digit codes the API emails instead of a link.
    emailOTPClient(),
    // @end
  ],
})
