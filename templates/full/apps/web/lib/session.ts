import { cache } from "react"
import { headers } from "next/headers"
import { getLocale } from "next-intl/server"
// The language-aware redirect: /ar/dashboard sends to /ar/login, not /login.
import { redirect } from "@/i18n/navigation"
// @feature roles
import { forbidden } from "next/navigation"
import type { Permission } from "@workspace/contracts"
// @end

/**
 * Server-side session checks for pages, layouts and server actions.
 *
 * The web app deliberately does NOT build its own Better Auth instance: a second copy of the plugin list and
 * the settings could drift from the API's. Both calls below ask the API's own endpoints, with the visitor's
 * cookie forwarded: one auth server, one source of truth.
 *
 * `API_INTERNAL_URL` is where the web SERVER reaches the API (in Docker: the api's service name, which skips
 * the public domain). Unset, the public NEXT_PUBLIC_API_URL is used.
 */
export const API = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL

export type SessionUser = {
  id: string
  email: string
  name: string
  image?: string | null
  role?: string | null
}

/** The signed-in person, or null. Cached for the length of one request. */
export const getSession = cache(async (): Promise<{ user: SessionUser } | null> => {
  const cookie = (await headers()).get("cookie")
  if (!cookie) return null

  const res = await fetch(`${API}/api/auth/get-session`, { headers: { cookie }, cache: "no-store" })
  if (!res.ok) return null

  // Better Auth answers 200 with an empty body (or "null") for "no session".
  const text = await res.text()
  return text && text !== "null" ? (JSON.parse(text) as { user: SessionUser }) : null
})

/**
 * For a page or a server action that needs an account: no session sends the person to /login and back.
 * Returns the person, so the caller can use `user.id` (every query is scoped to it).
 */
export async function requireSession(returnTo = "/dashboard"): Promise<SessionUser> {
  const session = await getSession()
  if (!session?.user) redirect({ href: { pathname: "/login", query: { next: returnTo } }, locale: await getLocale() })
  return session!.user
}

// @feature roles
/** Asks the admin plugin's own `has-permission` endpoint: the rules live in ONE place (contracts + the API). */
export async function can(permission: Permission): Promise<boolean> {
  const cookie = (await headers()).get("cookie")
  if (!cookie) return false

  const res = await fetch(`${API}/api/auth/admin/has-permission`, {
    method: "POST",
    // Better Auth refuses a POST without a trusted Origin (CSRF).
    headers: { cookie, "content-type": "application/json", origin: process.env.WEB_URL ?? "" },
    body: JSON.stringify({ permissions: permission }),
    cache: "no-store",
  })
  if (!res.ok) return false
  const { success } = (await res.json()) as { success: boolean }
  return success
}

/** Page guard: no session redirects to /login, a session without the permission gets the 403 page. */
export async function requirePagePermission(permission: Permission, returnTo = "/dashboard"): Promise<SessionUser> {
  const user = await requireSession(returnTo)
  if (!(await can(permission))) forbidden()
  return user
}

/**
 * Server-action guard. THROWS, so a caller that forgets to look at the result still fails closed.
 * Never the only check: the API route behind a feature has its own `requirePermission`.
 */
export async function requireActionPermission(permission: Permission): Promise<SessionUser> {
  const user = await requireSession()
  if (!(await can(permission))) throw new Error("FORBIDDEN")
  return user
}
// @end
