import { getSessionCookie } from "better-auth/cookies"
import { NextResponse, type NextRequest } from "next/server"
// @feature i18n
import createIntlMiddleware from "next-intl/middleware"
// @end
// @feature demo
import { demoResetting } from "@workspace/queue/demo"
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
async function route(request: NextRequest) {
  const prefix = request.nextUrl.pathname.match(LOCALE_PREFIX)?.[0] ?? ""
  const path = request.nextUrl.pathname.slice(prefix.length) || "/"

  // @feature demo
  // The demo site while its hourly reset runs: the data is half-empty, so say so (one Redis read per page, only there).
  // ponytail: a Redis that does not answer costs those pages up to 2 s each; fine on a demo, never on a real site (the switch is off there)
  if (process.env.DEMO_SITE === "true" && path !== "/back-soon" && (await demoResetting())) {
    const headers = new Headers(request.headers)
    let page = "/back-soon"
    // @feature i18n
    // next-intl's own middleware is skipped here, so the page's language is passed on the way it would have been
    const locale = prefix.slice(1) || routing.defaultLocale
    headers.set("X-NEXT-INTL-LOCALE", locale)
    page = `/${locale}/back-soon`
    // @end
    return NextResponse.rewrite(new URL(page, request.url), { request: { headers } })
  }
  // @end

  if ((path === "/dashboard" || path.startsWith("/dashboard/")) && !getSessionCookie(request)) {
    // keep the person's language: /ar/dashboard sends to /ar/login
    const url = new URL(`${prefix}/login`, request.url)
    url.searchParams.set("next", path)
    return NextResponse.redirect(url)
  }
  return proceed(request)
}

export async function proxy(request: NextRequest) {
  const response = await route(request)
  // @feature demo
  // A demo must not show up in search results.
  if (process.env.DEMO_SITE === "true") response.headers.set("X-Robots-Tag", "noindex")
  // @end
  return response
}

// Every page, but not the API, Next's own files or anything with a file extension.
export const config = { matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"] }
