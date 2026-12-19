import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm"
import { itemName, lineTotals, type OrderListQuery, type OrderRequest, type RefundStatus } from "@workspace/contracts"
import { db, type Tx } from "../client"
import { order, orderItem, refund } from "../schema/order"

/**
 * The ONE place that reads and writes orders. The API and the web both call these. What a payment does to an order is
 * in `payments.ts`, what a refund does in `refunds.ts`. A person reaches only their own orders (`userId` in every query).
 */

type Order = typeof order.$inferSelect
export type OrderDetail = Order & { items: (typeof orderItem.$inferSelect)[]; refunds: { amount: string; status: RefundStatus }[] }

/** The order with its lines and refunds. */
async function withParts(row: Order | undefined): Promise<OrderDetail | null> {
  if (!row) return null
  const [items, refunds] = await Promise.all([
    db.select().from(orderItem).where(eq(orderItem.orderId, row.id)).orderBy(asc(orderItem.name)),
    db.select({ amount: refund.amount, status: refund.status }).from(refund).where(eq(refund.orderId, row.id)).orderBy(asc(refund.createdAt), asc(refund.id)),
  ])
  return { ...row, items, refunds }
}

/** The order is over without being paid. Only an order that still waits is closed. */
export async function closeOrder(tx: Tx, orderId: string, status: "failed" | "expired") {
  await tx
    .update(order)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(order.id, orderId), eq(order.status, "awaiting_payment")))
}

export type CreateOrderResult = { ok: true; order: OrderDetail } | { ok: false; error: "ORDER_CLOSED" }

/**
 * Places an order at the shop's own prices (the browser sends none). The request's `checkoutKey` makes it idempotent:
 * the same key again, even at the same moment, is the same order. A key whose order is over, or is someone else's,
 * answers ORDER_CLOSED: press Pay again for a new key.
 */
export async function createOrder(input: { userId: string; email: string; request: OrderRequest }): Promise<CreateOrderResult> {
  const { request } = input
  const { locale, buyer, checkoutKey } = request
  const { lines, total } = lineTotals(request.items)
  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(order)
      .values({ userId: input.userId, checkoutKey, email: input.email, locale, total, ...buyer })
      .onConflictDoNothing({ target: order.checkoutKey })
      .returning({ id: order.id })
    if (row) await tx.insert(orderItem).values(lines.map((line) => ({ orderId: row.id, itemId: line.id, name: itemName(line.id, locale), qty: line.qty, unitPrice: line.unitPrice, lineTotal: line.lineTotal })))
    return row
  })
  const [mine] = await db.select().from(order).where(eq(order.checkoutKey, checkoutKey))
  if (!mine || mine.userId !== input.userId || (!created && mine.status !== "awaiting_payment")) return { ok: false, error: "ORDER_CLOSED" }
  return { ok: true, order: (await withParts(mine))! }
}

export async function getMyOrder(userId: string, number: number): Promise<OrderDetail | null> {
  const [row] = await db.select().from(order).where(and(eq(order.userId, userId), eq(order.number, number)))
  return withParts(row)
}

/** A person's orders, newest first. */
export function listMyOrders(userId: string) {
  return db.select().from(order).where(eq(order.userId, userId)).orderBy(desc(order.createdAt), desc(order.id)).limit(50)
}

const sortColumn = { createdAt: order.createdAt, number: order.number, total: order.total, status: order.status } as const

/** The admin's table: every order, paged, sorted, found by order number or by part of an e-mail address. */
export async function listOrders(input: OrderListQuery) {
  const q = input.q
  // `\`, `%` and `_` are typed as themselves, not as ILIKE's wildcards
  const byEmail = q ? ilike(order.email, `%${q.replace(/[\\%_]/g, "\\$&")}%`) : undefined
  const where = q ? or(byEmail, /^\d{1,9}$/.test(q) ? eq(order.number, Number(q)) : undefined) : undefined
  const direction = input.dir === "asc" ? asc : desc

  const [rows, [totals]] = await Promise.all([
    db
      .select({ id: order.id, number: order.number, email: order.email, firstName: order.firstName, lastName: order.lastName, status: order.status, total: order.total, createdAt: order.createdAt })
      .from(order)
      .where(where)
      // id breaks ties, so a page never repeats or skips a row
      .orderBy(direction(sortColumn[input.sort]), desc(order.id))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    db.select({ total: count() }).from(order).where(where),
  ])
  return { rows, total: totals?.total ?? 0 }
}
