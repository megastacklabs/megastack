import { Hono } from "hono"
import * as z from "zod"
import { confirmRequest, ErrorCode, orderListQuery } from "@workspace/contracts"
import { listOrders } from "@workspace/db/queries/orders"
import { refundOrder } from "@workspace/db/queries/refunds"
import { refundNow } from "../lib/payments"
import { validate } from "../lib/validate"
import { requirePermission } from "../middleware/require-permission"
import { sessionMiddleware, type SessionVars } from "../middleware/session"

/** Every order, and the full refund of a paid one: for staff only (`order:read` and `order:refund`). */
export const adminOrders = new Hono<{ Variables: SessionVars }>()
  .use(sessionMiddleware)

  .get("/", requirePermission({ order: ["read"] }), validate("query", orderListQuery), async (c) => c.json(await listOrders(c.req.valid("query"))))

  // money moves only for a request that says so, as JSON: another site's form cannot send that with the person's cookie
  .post("/:id/refund", requirePermission({ order: ["refund"] }), validate("param", z.object({ id: z.uuid() })), validate("json", confirmRequest), async (c) => {
    const { id } = c.req.valid("param")
    const done = await refundOrder(id)
    if (!done.ok) return c.json({ code: ErrorCode[done.error] }, done.error === "NOT_FOUND" ? 404 : 409)
    await refundNow(id)
    return c.json({ ok: true })
  })
