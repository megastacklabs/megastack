/**
 * What a payment does to an order. The payment company is handed in (`PaymentProvider`), so this is tested with a fake.
 *
 * Money moves only for an `authorizing` attempt: `completePayment` sets that under the order's lock before it calls the
 * company (`checkPayment` only sends the same call again). An order that expired or failed is never charged, and an
 * attempt with no answer is asked about, never guessed.
 */
import { and, desc, eq, lt, notExists, or } from "drizzle-orm"
import type { PaymentProvider, PaymentResult } from "@workspace/contracts"
import { db, type Tx } from "../client"
import { order, payment } from "../schema/order"
import { closeOrder, getMyOrder, type OrderDetail } from "./orders"

export type Settled = {
  /** waiting: not known yet. closed: the order expired or was refunded, nothing was charged. */
  outcome: "paid" | "failed" | "waiting" | "closed" | "unknown"
  orderId?: string
  number?: number
  locale?: string
  /** This call made the order paid. */
  first?: boolean
  /** Why it failed: the payment company's code, or "3DS". */
  code?: string
}

type Order = typeof order.$inferSelect
type Attempt = typeof payment.$inferSelect

const about = (row: Order, outcome: Settled["outcome"]): Settled => ({ outcome, orderId: row.id, number: row.number, locale: row.locale })

/** Where an order stands for someone who comes back to it. */
function standing(row: Order, attempt: Attempt): Settled {
  if (row.status === "paid") return about(row, "paid")
  if (row.status === "failed") return { ...about(row, "failed"), code: attempt.errorCode ?? undefined }
  if (row.status !== "awaiting_payment") return about(row, "closed")
  return attempt.status === "failed" ? { ...about(row, "failed"), code: attempt.errorCode ?? undefined } : about(row, "waiting")
}

async function lockBoth(tx: Tx, attempt: Attempt) {
  const [row] = await tx.select().from(order).where(eq(order.id, attempt.orderId)).for("update")
  const [fresh] = await tx.select().from(payment).where(eq(payment.id, attempt.id))
  return { row: row!, fresh: fresh! }
}

const mark = (tx: Tx, attempt: Attempt, set: Partial<Attempt>) => tx.update(payment).set({ ...set, updatedAt: new Date() }).where(eq(payment.id, attempt.id))

/** Where the payment of one's own order stands, for a client that asks after the bank page. Someone else's: null. */
export async function paymentState(userId: string, number: number): Promise<(Settled & { outcome: "paid" | "failed" | "waiting" | "closed" }) | null> {
  const mine = await getMyOrder(userId, number)
  if (!mine) return null
  const [attempt] = await db.select().from(payment).where(eq(payment.orderId, mine.id)).orderBy(desc(payment.createdAt)).limit(1)
  const found = attempt ? standing(mine, attempt) : about(mine, mine.status === "awaiting_payment" ? "waiting" : mine.status === "failed" ? "failed" : mine.status === "paid" ? "paid" : "closed")
  return found as Settled & { outcome: "paid" | "failed" | "waiting" | "closed" }
}

/** The customer's own order that still needs paying, or null. */
export async function orderToPay(userId: string, number: number): Promise<OrderDetail | null> {
  const mine = await getMyOrder(userId, number)
  return mine?.status === "awaiting_payment" ? mine : null
}

export async function addPayment(orderId: string, paymentId: string, amount: string) {
  await db.insert(payment).values({ orderId, paymentId, amount })
}

/** The newest attempt still at the bank for an order: a failed 3D Secure check comes back naming only the order. */
export async function startedPaymentOf(orderId: string): Promise<string | null> {
  const [row] = await db
    .select({ paymentId: payment.paymentId })
    .from(payment)
    .where(and(eq(payment.orderId, orderId), eq(payment.status, "started")))
    .orderBy(desc(payment.createdAt))
    .limit(1)
  return row?.paymentId ?? null
}

/** iyzico refused the card before the bank's page: the order is over. */
export async function failOrder(orderId: string) {
  await db.transaction(async (tx) => {
    const [row] = await tx.select({ status: order.status }).from(order).where(eq(order.id, orderId)).for("update")
    const [busy] = await tx.select({ id: payment.id }).from(payment).where(and(eq(payment.orderId, orderId), eq(payment.status, "authorizing")))
    if (row?.status === "awaiting_payment" && !busy) await closeOrder(tx, orderId, "failed")
  })
}

/** The customer is back from the bank: `approved` is what the (signed) return said. */
export async function completePayment(paymentId: string, approved: boolean, provider: PaymentProvider): Promise<Settled> {
  const [attempt] = await db.select().from(payment).where(eq(payment.paymentId, paymentId))
  if (!attempt) return { outcome: "unknown" }

  // ours to take, or what the person should be told instead
  const claim = await db.transaction(async (tx): Promise<{ take: Order } | { say: Settled }> => {
    const { row, fresh } = await lockBoth(tx, attempt)
    if (fresh.status !== "started" || row.status !== "awaiting_payment") return { say: standing(row, fresh) }
    // another attempt's money is being taken: this order is not over, whatever this one says
    const [busy] = await tx.select({ id: payment.id }).from(payment).where(and(eq(payment.orderId, row.id), eq(payment.status, "authorizing")))
    if (!approved) {
      await mark(tx, attempt, { status: "failed", errorCode: "3DS" })
      if (busy) return { say: about(row, "waiting") }
      await closeOrder(tx, row.id, "failed")
      return { say: { ...about(row, "failed"), code: "3DS" } }
    }
    if (busy) return { say: about(row, "waiting") }
    await mark(tx, attempt, { status: "authorizing" })
    return { take: row }
  })
  if ("say" in claim) return claim.say

  let result: PaymentResult
  try {
    result = await provider.complete({ paymentId, orderId: attempt.orderId, amount: attempt.amount })
  } catch (error) {
    console.error("[payment] no answer to complete, the sweep will ask", paymentId, error instanceof Error ? error.message : error)
    return about(claim.take, "waiting")
  }
  return settle(attempt, result)
}

/** Writes down what the company answered about an `authorizing` attempt. */
async function settle(attempt: Attempt, result: PaymentResult): Promise<Settled> {
  return db.transaction(async (tx) => {
    const { row, fresh } = await lockBoth(tx, attempt)
    if (fresh.status !== "authorizing") return standing(row, fresh)
    if (result.state === "review" || result.state === "open" || result.state === "approved") return about(row, "waiting")
    if (result.state === "failed") {
      await mark(tx, attempt, { status: "failed", errorCode: result.code })
      if (row.status === "awaiting_payment") await closeOrder(tx, row.id, "failed")
      return { ...about(row, "failed"), code: result.code }
    }
    if (result.orderId !== row.id || result.amount !== row.total || row.status !== "awaiting_payment") {
      console.error("[payment] money was taken that does not match its order: check it by hand", { paymentId: attempt.paymentId, order: row.number })
      await mark(tx, attempt, { status: "check", items: result.items })
      return about(row, "waiting")
    }
    await mark(tx, attempt, { status: "paid", items: result.items })
    await tx.update(order).set({ status: "paid", updatedAt: new Date() }).where(eq(order.id, row.id))
    return { ...about(row, "paid"), first: true }
  })
}

/**
 * Asks the company about an attempt with no answer yet, and does what its answer allows. The worker's sweep and iyzico's
 * webhook both come here, so nothing they were told is believed. Throws when the company does not answer.
 */
export async function checkPayment(paymentId: string, provider: PaymentProvider, olderThanMinutes = 30): Promise<Settled> {
  const [attempt] = await db.select().from(payment).where(eq(payment.paymentId, paymentId))
  if (!attempt) return { outcome: "unknown" }
  const row = (await db.select().from(order).where(eq(order.id, attempt.orderId)))[0]!
  const started = attempt.status === "started"
  if (attempt.status !== "authorizing" && !(started && row.status === "awaiting_payment")) return standing(row, attempt)

  const inTime = row.createdAt >= new Date(Date.now() - olderThanMinutes * 60_000)
  // young: the customer's own return, or the answer to `complete`, may still be on its way
  if (Date.now() - attempt.updatedAt.getTime() < (started ? 2 : 1) * 60_000) return about(row, "waiting")
  // never sent to be taken and the order's time is over: nothing was charged, and the sweep expires it
  if (started && !inTime) return about(row, "waiting")

  let result = await provider.lookup(paymentId)
  // the customer passed the bank page and their browser never came back
  if (started) return result.state === "approved" ? completePayment(paymentId, true, provider) : about(row, "waiting")

  // `complete` never arrived: send it again
  if (result.state === "approved" && inTime) result = await provider.complete({ paymentId, orderId: attempt.orderId, amount: attempt.amount })
  if (result.state !== "open" && result.state !== "approved") return settle(attempt, result)
  if (inTime) return about(row, "waiting")
  // nothing was taken, long enough ago
  await db.transaction(async (tx) => {
    const { row, fresh } = await lockBoth(tx, attempt)
    if (fresh.status !== "authorizing" || row.status !== "awaiting_payment") return
    await mark(tx, attempt, { status: "failed", errorCode: "NOT_TAKEN" })
    await closeOrder(tx, row.id, "expired")
  })
  return about(row, "closed")
}

/**
 * Run by the worker every minute. Asks about attempts with no answer, and expires orders nobody paid in time.
 * No answer changes nothing: an order whose money may have been taken never expires.
 */
export async function sweepUnpaid(provider: PaymentProvider | null, olderThanMinutes = 30): Promise<Settled[]> {
  const found: Settled[] = []
  const cutoff = new Date(Date.now() - olderThanMinutes * 60_000)

  // ponytail: an abandoned bank page is asked about every minute until its order expires
  const unanswered = await db
    .select({ paymentId: payment.paymentId })
    .from(payment)
    .innerJoin(order, eq(order.id, payment.orderId))
    .where(or(eq(payment.status, "authorizing"), and(eq(payment.status, "started"), eq(order.status, "awaiting_payment"))))
    // newest first: those can still be finished in time, and ones that are never answered must not fill the 50
    .orderBy(desc(payment.createdAt))
    .limit(50)
  for (const { paymentId } of provider ? unanswered : []) {
    try {
      found.push(await checkPayment(paymentId, provider!, olderThanMinutes))
    } catch (error) {
      console.error("[payment] no answer about", paymentId, error instanceof Error ? error.message : error)
    }
  }

  const authorizing = db.select({ id: payment.id }).from(payment).where(and(eq(payment.orderId, order.id), eq(payment.status, "authorizing")))
  const old = await db
    .select({ id: order.id })
    .from(order)
    .where(and(eq(order.status, "awaiting_payment"), lt(order.createdAt, cutoff), notExists(authorizing)))
    .limit(200)
  for (const { id } of old) {
    await db.transaction(async (tx) => {
      const [row] = await tx.select({ status: order.status }).from(order).where(eq(order.id, id)).for("update")
      const [busy] = await tx.select({ id: payment.id }).from(payment).where(and(eq(payment.orderId, id), eq(payment.status, "authorizing")))
      if (row?.status === "awaiting_payment" && !busy) await closeOrder(tx, id, "expired")
    })
  }
  return found
}
