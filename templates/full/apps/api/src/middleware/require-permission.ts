// @feature roles
import { createMiddleware } from "hono/factory"
import { ErrorCode, type Permission } from "@workspace/contracts"
import { auth } from "../lib/auth"
import type { SessionVars } from "./session"

/**
 * Refuses a request whose session does not hold the permission. The check is Better Auth's own
 * (`userHasPermission`), reading the same `ac` + `roles` the admin plugin was given: nothing to keep in step.
 *
 *   app.get("/users", requirePermission({ user: ["list"] }), ...)
 *
 * Mount it AFTER sessionMiddleware. 401 = "sign in and retry"; 403 = "signed in and still refused".
 */
export function requirePermission(permission: Permission) {
  return createMiddleware<{ Variables: SessionVars }>(async (c, next) => {
    if (!c.get("user")) return c.json({ code: ErrorCode.UNAUTHORIZED }, 401)

    const { success } = await auth.api.userHasPermission({
      headers: c.req.raw.headers,
      body: { permissions: permission as Record<string, string[]> },
    })
    if (!success) return c.json({ code: ErrorCode.FORBIDDEN }, 403)

    await next()
  })
}
// @end
