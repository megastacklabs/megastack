/**
 * Money going back. Refunding an order writes what is owed as `due` in the same transaction as the change that owes it;
 * `sendDueRefunds` sends it afterwards, from the API at once and from the worker's sweep.
 */
import { and, desc, eq, lt, ne } from "drizzle-orm"
import type { PaymentProvider } from "@workspace/contracts"
import { db } from "../client"
import { order, payment, refund } from "../schema/order"

export type RefundResult = { ok: true } | { ok: false; error: "WRONG_STEP" | "NOT_FOUND" }

/** Gives a PAID order's money back in full: staff only (the API checks the permission). Everything else is refused. */
export function refundOrder(orderId: string): Promise<RefundResult> {
  return db.transaction(async (tx): Promise<RefundResult> => {
    const [row] = await tx.select({ status: order.status }).from(order).where(eq(order.id, orderId)).for("update")
    if (!row) return { ok: false, error: "NOT_FOUND" }
    if (row.status !== "paid") return { ok: false, error: "WRONG_STEP" }
    const [taken] = await tx.select({ items: payment.items }).from(payment).where(and(eq(payment.orderId, orderId), eq(payment.status, "paid")))
    const owed = taken?.items?.filter((item) => item.amount !== "0.00") ?? []
    // an order called paid with nothing to give back is not one we can refund: never say "refunded" for no money sent
    if (!owed.length) return { ok: false, error: "WRONG_STEP" }
    await tx.update(order).set({ status: "refunded", updatedAt: new Date() }).where(eq(order.id, orderId))
    await tx.insert(refund).values(owed.map(({ transactionId, amount }) => ({ orderId, transactionId, amount })))
    return { ok: true }
  })
}

/**
 * How long an unanswered request is given before the company is asked about it. The request itself gives up after 20
 * seconds, but the company may still be working on it, and for part of a line it would take a second one too.
 */
const UNANSWERED_MINUTES = 30

/**
 * What became of this one at the company, asked by the reference it was sent with: `sent`, `due` (it knows nothing of
 * it: safe to send), or `check` (it lists it but not as done: never send it again, ask later). Throws when it cannot
 * be asked.
 */
async function whatBecame(provider: PaymentProvider, row: typeof refund.$inferSelect): Promise<"sent" | "due" | "check"> {
  const [paid] = await db.select({ paymentId: payment.paymentId }).from(payment).where(and(eq(payment.orderId, row.orderId), eq(payment.status, "paid")))
  if (!paid) return "due"
  const listed = await provider.refunded(paid.paymentId)
  if (listed.all || listed.refs.includes(row.id)) return "sent"
  return listed.unclear?.includes(row.id) ? "check" : "due"
}

/**
 * Sends what is owed, and says which orders now have ALL of their money on its way. Each row is marked `check` BEFORE
 * it is sent: whoever else comes by leaves it alone. A `check` row that got no answer is settled by asking
 * (`whatBecame`). The company refuses to give a whole line back twice, but NOT a part of one (tried in the sandbox):
 * this asking is the only thing between a lost answer and paying twice.
 */
export async function sendDueRefunds(provider: PaymentProvider, orderId?: string): Promise<{ orderId: string }[]> {
  const only = orderId ? eq(refund.orderId, orderId) : undefined
  const sent = new Set<string>()

  const longAgo = new Date(Date.now() - UNANSWERED_MINUTES * 60_000)
  const unanswered = await db.select().from(refund).where(and(eq(refund.status, "check"), lt(refund.triedAt, longAgo), only)).limit(50)
  for (const row of unanswered) {
    try {
      const status = await whatBecame(provider, row)
      // still the same old try: another run may have sent it again meanwhile
      const settled = await db
        .update(refund)
        .set({ status })
        .where(and(eq(refund.id, row.id), eq(refund.status, "check"), lt(refund.triedAt, longAgo)))
        .returning({ id: refund.id })
      if (status === "sent" && settled.length) sent.add(row.orderId)
    } catch (error) {
      console.error("[refund] could not ask what became of it, it will be asked again", { refund: row.id, message: error instanceof Error ? error.message : error })
    }
  }

  const due = await db
    .select()
    .from(refund)
    .where(and(eq(refund.status, "due"), only))
    // ponytail: a refused one is tried every minute for ever; newest first, so those never fill the 50
    .orderBy(desc(refund.createdAt))
    .limit(50)

  for (const row of due) {
    const [mine] = await db.update(refund).set({ status: "check", triedAt: new Date() }).where(and(eq(refund.id, row.id), eq(refund.status, "due"))).returning({ id: refund.id })
    if (!mine) continue
    try {
      const answer = await provider.refund({ transactionId: row.transactionId, amount: row.amount, ref: row.id })
      // "refused" is also the answer for money that has already gone back
      const status = answer.ok ? "sent" : await whatBecame(provider, row)
      await db.update(refund).set({ status }).where(eq(refund.id, row.id))
      if (status === "sent") sent.add(row.orderId)
      else if (!answer.ok) console.warn("[refund] refused", { refund: row.id, code: answer.code, next: status })
    } catch (error) {
      console.error("[refund] no answer, the company will be asked about it", { refund: row.id, message: error instanceof Error ? error.message : error })
    }
  }

  const whole: { orderId: string }[] = []
  for (const id of sent) {
    const [left] = await db.select({ id: refund.id }).from(refund).where(and(eq(refund.orderId, id), ne(refund.status, "sent"))).limit(1)
    if (!left) whole.push({ orderId: id })
  }
  return whole
}
