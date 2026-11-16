import { count } from "drizzle-orm"
import { Hono } from "hono"
import { db, schema } from "@workspace/db"
import { requirePermission } from "../middleware/require-permission"
import { sessionMiddleware, type SessionVars } from "../middleware/session"

/**
 * An example of a route that needs a permission, not just a session. `requirePermission` asks Better Auth's own
 * check (the same `ac` + `roles` the dashboard uses): a signed-out caller gets 401, a signed-in one without
 * `user:list` gets 403. Copy this shape for your own admin-only routes.
 */
export const admin = new Hono<{ Variables: SessionVars }>()
  .use(sessionMiddleware)
  .get("/users/count", requirePermission({ user: ["list"] }), async (c) => {
    const [row] = await db.select({ total: count() }).from(schema.user)
    return c.json({ total: row?.total ?? 0 })
  })
