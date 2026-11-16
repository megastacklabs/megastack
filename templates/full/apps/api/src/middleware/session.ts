import { createMiddleware } from "hono/factory"
import { ErrorCode } from "@workspace/contracts"
import { auth, type Session } from "../lib/auth"

export type SessionVars = {
  user: Session["user"] | null
  session: Session["session"] | null
}

/** Puts the signed-in person (or null) on the context. Mount it on the routes that need to know. */
export const sessionMiddleware = createMiddleware<{ Variables: SessionVars }>(async (c, next) => {
  const result = await auth.api.getSession({ headers: c.req.raw.headers })
  c.set("user", result?.user ?? null)
  c.set("session", result?.session ?? null)
  await next()
})

/** A signed-in route: no session is 401 (the client sends the person to sign in). */
export const signedIn = createMiddleware<{ Variables: SessionVars }>(async (c, next) => {
  if (!c.get("user")) return c.json({ code: ErrorCode.UNAUTHORIZED }, 401)
  await next()
})
