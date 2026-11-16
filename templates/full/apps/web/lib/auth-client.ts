import { createAuthClient } from "better-auth/react"
// @feature roles
import { adminClient } from "better-auth/client/plugins"
import { ac, roles } from "@workspace/contracts"
// @end
// @feature social
import { emailOTPClient } from "better-auth/client/plugins"
// @end

/**
 * Better Auth's client for the BROWSER: it calls the API (NEXT_PUBLIC_API_URL) directly, so the session cookie
 * is set by the API and the per-IP rate limits see the person's own address.
 */
export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  plugins: [
    // @feature social
    emailOTPClient(),
    // @end
    // @feature roles
    adminClient({ ac, roles }),
    // @end
  ],
})
