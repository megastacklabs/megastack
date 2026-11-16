import { getSessionCookie } from "better-auth/cookies"
import { NextResponse, type NextRequest } from "next/server"
// @feature i18n
import createIntlMiddleware from "next-intl/middleware"
// @end
import { routing } from "./i18n/routing"

/** "/ar/dashboard/todos": the prefix is "/ar", the path "/dashboard/todos". */
const LOCALE_PREFIX = new RegExp(`^/(${routing.locales.join("|")})(?=/|$)`)

/** What runs after the guard. Without the "Languages" feature nothing is rewritten. */
let proceed = (_request: NextRequest): Response => NextResponse.next()
// @feature i18n
// Maps /login to the [locale] folder and /ar/login to Arabic.
proceed = createIntlMiddleware(routing)
// @end

/**
 * Next 16's `proxy` (the old middleware). An optimistic first gate: no session COOKIE means no dashboard,
 * without a network call. The real check is `requireSession()` in the dashboard layout, which asks the API.
 */
export function proxy(request: NextRequest) {
  const prefix = request.nextUrl.pathname.match(LOCALE_PREFIX)?.[0] ?? ""
  const path = request.nextUrl.pathname.slice(prefix.length) || "/"

  if ((path === "/dashboard" || path.startsWith("/dashboard/")) && !getSessionCookie(request)) {
    // keep the person's language: /ar/dashboard sends to /ar/login
    const url = new URL(`${prefix}/login`, request.url)
    url.searchParams.set("next", path)
    return NextResponse.redirect(url)
  }
  return proceed(request)
}

// Every page, but not the API, Next's own files or anything with a file extension.
export const config = { matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"] }
