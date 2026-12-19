import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { db } from "../src/client"
import { getMyOrder } from "../src/queries/orders"
import { addPayment } from "../src/queries/payments"
import { refundOrder, sendDueRefunds } from "../src/queries/refunds"
import { order, payment, refund } from "../src/schema/order"
import { bank, place } from "./shop-helpers"

const status = async (id: string) => (await db.select({ s: order.status }).from(order).where(eq(order.id, id)))[0]!.s
const refunds = async (orderId: string) => (await db.select().from(refund).where(eq(refund.orderId, orderId))).map((r) => [r.amount, r.status]).sort()

/** A paid order with two lines at the payment company: what the money was taken with. */
async function paid() {
  const made = await place()
  const items = [
    { itemId: "a", transactionId: randomUUID(), amount: "70.00" },
    { itemId: "b", transactionId: randomUUID(), amount: "29.80" },
  ]
  await db.insert(payment).values({ orderId: made.id, paymentId: randomUUID(), amount: made.total, status: "paid", items })
  await db.update(order).set({ status: "paid" }).where(eq(order.id, made.id))
  return { ...made, items }
}

test("refunding a paid order sends every line back once, to the kurus", async () => {
  const a = await paid()
  assert.deepEqual(await refundOrder(a.id), { ok: true })
  assert.equal(await status(a.id), "refunded")
  assert.deepEqual(await refunds(a.id), [["29.80", "due"], ["70.00", "due"]])

  const fake = bank()
  assert.deepEqual(await sendDueRefunds(fake.provider, a.id), [{ orderId: a.id }])
  assert.deepEqual(fake.sent.map((s) => [s.transactionId, s.amount]).sort(), a.items.map((i) => [i.transactionId, i.amount]).sort())
  assert.deepEqual(await refunds(a.id), [["29.80", "sent"], ["70.00", "sent"]])
  // nothing left to do, and nobody is told twice
  assert.deepEqual(await sendDueRefunds(fake.provider, a.id), [])
  assert.equal(fake.sent.length, 2)

  const seen = (await getMyOrder(a.userId, a.number))!
  assert.equal(seen.status, "refunded")
  assert.deepEqual(seen.refunds.map((r) => r.status), ["sent", "sent"])
})

test("two presses at once refund once and owe the money once; two senders at once send each line once", async () => {
  const a = await paid()
  const both = await Promise.all([refundOrder(a.id), refundOrder(a.id)])
  assert.equal(both.filter((r) => r.ok).length, 1)
  assert.equal((await refunds(a.id)).length, 2)
  const fake = bank()
  await Promise.all([sendDueRefunds(fake.provider, a.id), sendDueRefunds(fake.provider, a.id)])
  assert.equal(fake.sent.length, 2)
})

test("only a paid order can be refunded; nothing else is, and nothing is owed", async () => {
  const unpaid = await place()
  await addPayment(unpaid.id, randomUUID(), unpaid.total)
  assert.deepEqual(await refundOrder(unpaid.id), { ok: false, error: "WRONG_STEP" })
  const done = await paid()
  await refundOrder(done.id)
  assert.deepEqual(await refundOrder(done.id), { ok: false, error: "WRONG_STEP" })
  assert.deepEqual(await refundOrder(randomUUID()), { ok: false, error: "NOT_FOUND" })
  assert.equal(await status(unpaid.id), "awaiting_payment")
  assert.deepEqual(await refunds(unpaid.id), [])
})

test("a refusal is tried again; a row with no answer is left alone while its request may still be running", async () => {
  const refused = await paid()
  await refundOrder(refused.id)
  assert.deepEqual(await sendDueRefunds(bank({ refund: "refused" }).provider, refused.id), [])
  assert.deepEqual(await refunds(refused.id), [["29.80", "due"], ["70.00", "due"]])
  assert.deepEqual(await sendDueRefunds(bank().provider, refused.id), [{ orderId: refused.id }])

  const lost = await paid()
  await refundOrder(lost.id)
  assert.deepEqual(await sendDueRefunds(bank({ refund: "silent" }).provider, lost.id), [])
  assert.deepEqual(await refunds(lost.id), [["29.80", "check"], ["70.00", "check"]])
  const later = bank()
  await sendDueRefunds(later.provider, lost.id)
  assert.equal(later.sent.length, 0)
})

/** A refunded order whose refunds were sent and never answered, long enough ago to ask about. */
async function unanswered() {
  const a = await paid()
  await refundOrder(a.id)
  await sendDueRefunds(bank({ refund: "silent" }).provider, a.id)
  await db.update(refund).set({ triedAt: new Date(Date.now() - 31 * 60_000) }).where(eq(refund.orderId, a.id))
  const rows = await db.select().from(refund).where(eq(refund.orderId, a.id))
  return { ...a, refs: rows.map((r) => r.id) }
}

test("no answer is asked about later: what the company has done is marked sent and never sent again", async () => {
  const a = await unanswered()
  const fake = bank({ report: () => ({ all: false, refs: a.refs }) })
  assert.deepEqual(await sendDueRefunds(fake.provider, a.id), [{ orderId: a.id }])
  assert.deepEqual(await refunds(a.id), [["29.80", "sent"], ["70.00", "sent"]])
  assert.equal(fake.sent.length, 0)
})

test("no answer and nothing done at the company: it is sent again, once", async () => {
  const a = await unanswered()
  const fake = bank()
  assert.deepEqual(await sendDueRefunds(fake.provider, a.id), [{ orderId: a.id }])
  assert.deepEqual(fake.sent.map((s) => s.ref).sort(), a.refs.sort())
  assert.deepEqual(await refunds(a.id), [["29.80", "sent"], ["70.00", "sent"]])
})

test("half an hour passes before an unanswered one is asked about: the first try may still be on its way", async () => {
  const a = await unanswered()
  await db.update(refund).set({ triedAt: new Date(Date.now() - 29 * 60_000) }).where(eq(refund.orderId, a.id))
  const fake = bank()
  await sendDueRefunds(fake.provider, a.id)
  assert.equal(fake.sent.length, 0)
  assert.deepEqual(await refunds(a.id), [["29.80", "check"], ["70.00", "check"]])
})

test("while the company cannot be asked, nothing is sent again", async () => {
  const a = await unanswered()
  const fake = bank({ report: () => "silent" })
  assert.deepEqual(await sendDueRefunds(fake.provider, a.id), [])
  assert.deepEqual(await refunds(a.id), [["29.80", "check"], ["70.00", "check"]])
  assert.equal(fake.sent.length, 0)
})

test("listed by the company but not as done: never sent again, asked about later", async () => {
  const a = await unanswered()
  const fake = bank({ report: () => ({ all: false, refs: [], unclear: a.refs }) })
  assert.deepEqual(await sendDueRefunds(fake.provider, a.id), [])
  assert.deepEqual(await refunds(a.id), [["29.80", "check"], ["70.00", "check"]])
  assert.equal(fake.sent.length, 0)
  // and the same when the company refuses a send and lists it like that
  const b = await paid()
  await refundOrder(b.id)
  await sendDueRefunds(bank({ refund: "refused", report: (sent) => ({ all: false, refs: [], unclear: sent.map((s) => s.ref) }) }).provider, b.id)
  assert.deepEqual(await refunds(b.id), [["29.80", "check"], ["70.00", "check"]])
})

test("a refusal for money already given back counts as sent; a payment refunded by hand in full does too", async () => {
  const already = await paid()
  await refundOrder(already.id)
  const fake = bank({ refund: "refused", report: (sent) => ({ all: false, refs: sent.map((s) => s.ref) }) })
  assert.deepEqual(await sendDueRefunds(fake.provider, already.id), [{ orderId: already.id }])
  assert.deepEqual(await refunds(already.id), [["29.80", "sent"], ["70.00", "sent"]])

  const byHand = await paid()
  await refundOrder(byHand.id)
  assert.deepEqual(await sendDueRefunds(bank({ refund: "refused", report: () => ({ all: true, refs: [] }) }).provider, byHand.id), [{ orderId: byHand.id }])
})

test("an order called paid with no money to give back is not refunded, and is not marked so", async () => {
  const made = await place()
  await db.update(order).set({ status: "paid" }).where(eq(order.id, made.id))
  assert.deepEqual(await refundOrder(made.id), { ok: false, error: "WRONG_STEP" })
  assert.equal(await status(made.id), "paid")
  assert.deepEqual(await refunds(made.id), [])
})
