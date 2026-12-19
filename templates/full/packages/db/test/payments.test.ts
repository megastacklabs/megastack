import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import type { PaymentProvider } from "@workspace/contracts"
import { db } from "../src/client"
import { getMyOrder } from "../src/queries/orders"
import { addPayment, checkPayment, completePayment, failOrder, orderToPay, paymentState, startedPaymentOf, sweepUnpaid } from "../src/queries/payments"
import { order, payment } from "../src/schema/order"
import { bank, place } from "./shop-helpers"

const orderRow = async (id: string) => (await db.select().from(order).where(eq(order.id, id)))[0]!
const attempts = async (orderId: string) => (await db.select().from(payment).where(eq(payment.orderId, orderId))).map((p) => p.status)

/** An order waiting for its money, with one attempt at paying it. */
async function unpaid() {
  const made = await place()
  const paymentId = randomUUID()
  await addPayment(made.id, paymentId, made.total)
  return { userId: made.userId, orderId: made.id, number: made.number, paymentId }
}

/** As if it happened that long ago. */
async function age(orderId: string, minutes = 31) {
  const then = new Date(Date.now() - minutes * 60_000)
  await db.update(order).set({ createdAt: then }).where(eq(order.id, orderId))
  await db.update(payment).set({ updatedAt: then }).where(eq(payment.orderId, orderId))
}

test("an approved payment takes the money once, however many times the return arrives", async () => {
  const a = await unpaid()
  const fake = bank()
  const [x, y] = await Promise.all([completePayment(a.paymentId, true, fake.provider), completePayment(a.paymentId, true, fake.provider)])
  assert.equal(fake.calls.complete, 1)
  assert.deepEqual([x, y].filter((r) => r.first).map((r) => [r.outcome, r.number, r.locale]), [["paid", a.number, "en"]])
  assert.equal((await orderRow(a.orderId)).status, "paid")
  assert.deepEqual(await attempts(a.orderId), ["paid"])
  // the bank's return opened again later
  assert.equal((await completePayment(a.paymentId, true, fake.provider)).outcome, "paid")
  assert.equal(fake.calls.complete, 1)
})

test("a declined card fails the order, and the reason is kept", async () => {
  const a = await unpaid()
  const fake = bank({ complete: "failed" })
  assert.deepEqual([(await completePayment(a.paymentId, true, fake.provider)).outcome, (await completePayment(a.paymentId, true, fake.provider)).code], ["failed", "10051"])
  assert.equal((await orderRow(a.orderId)).status, "failed")
  const [row] = await db.select().from(payment).where(eq(payment.orderId, a.orderId))
  assert.deepEqual([row!.status, row!.errorCode], ["failed", "10051"])
  assert.equal(fake.calls.complete, 1)
})

test("a return the bank did not approve takes nothing, and an unknown one does nothing", async () => {
  const a = await unpaid()
  const fake = bank()
  const first = await completePayment(a.paymentId, false, fake.provider)
  assert.deepEqual([first.outcome, first.code], ["failed", "3DS"])
  assert.equal((await completePayment(a.paymentId, false, fake.provider)).code, "3DS")
  assert.equal((await orderRow(a.orderId)).status, "failed")
  assert.equal((await completePayment("nobody", true, fake.provider)).outcome, "unknown")
  assert.equal(fake.calls.complete, 0)
})

test("an amount that is not the order's total marks nothing paid", async () => {
  const a = await unpaid()
  const fake = bank({ complete: "wrong-amount" })
  assert.equal((await completePayment(a.paymentId, true, fake.provider)).outcome, "waiting")
  assert.equal((await orderRow(a.orderId)).status, "awaiting_payment")
  assert.deepEqual(await attempts(a.orderId), ["check"])
})

test("money taken for another order marks nothing paid", async () => {
  const a = await unpaid()
  assert.equal((await completePayment(a.paymentId, true, bank({ complete: "wrong-order" }).provider)).outcome, "waiting")
  assert.equal((await orderRow(a.orderId)).status, "awaiting_payment")
  assert.deepEqual(await attempts(a.orderId), ["check"])
})

test("an order whose money is being taken is not charged by a second attempt", async () => {
  const a = await unpaid()
  const second = randomUUID()
  await addPayment(a.orderId, second, (await orderRow(a.orderId)).total)
  const fake = bank({ complete: "review" })
  assert.equal((await completePayment(a.paymentId, true, fake.provider)).outcome, "waiting")
  assert.equal((await completePayment(second, true, fake.provider)).outcome, "waiting")
  assert.equal(fake.calls.complete, 1)
})

test("an order that is over is never charged by a late return", async () => {
  const a = await unpaid()
  await db.update(order).set({ status: "expired" }).where(eq(order.id, a.orderId))
  const fake = bank()
  assert.equal((await completePayment(a.paymentId, true, fake.provider)).outcome, "closed")
  assert.equal(fake.calls.complete, 0)
})

test("a lost answer: the sweep asks, and marks it paid instead of expiring it", async () => {
  const a = await unpaid()
  const fake = bank({ complete: "unreachable" })
  assert.equal((await completePayment(a.paymentId, true, fake.provider)).outcome, "waiting")
  assert.equal((await orderRow(a.orderId)).status, "awaiting_payment")
  await age(a.orderId)
  const found = await sweepUnpaid(fake.provider)
  assert.deepEqual(found.filter((r) => r.orderId === a.orderId).map((r) => [r.outcome, r.first]), [["paid", true]])
  assert.equal((await orderRow(a.orderId)).status, "paid")
})

test("when iyzico says nothing was taken: a young order waits, an old one expires and nothing is charged", async () => {
  const young = await unpaid()
  const old = await unpaid()
  for (const a of [young, old]) await completePayment(a.paymentId, true, bank({ complete: "unreachable" }).provider)
  // both answers have been missing for a while, but only one order is past its time
  await db.update(payment).set({ updatedAt: new Date(Date.now() - 5 * 60_000) }).where(eq(payment.orderId, young.orderId))
  await age(old.orderId)

  const fake = bank({ lookup: "open", complete: "open" })
  await sweepUnpaid(fake.provider)
  assert.deepEqual([(await orderRow(young.orderId)).status, await attempts(young.orderId)], ["awaiting_payment", ["authorizing"]])
  assert.deepEqual([(await orderRow(old.orderId)).status, await attempts(old.orderId)], ["expired", ["failed"]])
})

test("the sweep expires old unpaid orders, leaves young ones, and changes nothing without an answer", async () => {
  const old = await unpaid()
  const young = await unpaid()
  const stuck = await unpaid()
  await completePayment(stuck.paymentId, true, bank({ complete: "unreachable" }).provider)
  await age(old.orderId)
  await age(stuck.orderId)

  await sweepUnpaid(bank({ lookup: "unreachable" }).provider)
  assert.deepEqual([(await orderRow(old.orderId)).status, (await orderRow(young.orderId)).status, (await orderRow(stuck.orderId)).status], ["expired", "awaiting_payment", "awaiting_payment"])

  // iyzico says nobody finished it: now it may go
  await sweepUnpaid(bank({ lookup: "open" }).provider)
  assert.equal((await orderRow(stuck.orderId)).status, "expired")
})

test("only the owner can pay an order, and only while it waits", async () => {
  const a = await unpaid()
  assert.equal((await orderToPay(a.userId, a.number))?.id, a.orderId)
  assert.equal(await orderToPay("someone-else", a.number), null)
  await completePayment(a.paymentId, true, bank().provider)
  assert.equal(await orderToPay(a.userId, a.number), null)
  assert.equal((await getMyOrder(a.userId, a.number))?.status, "paid")
})

test("where a payment stands is told to its owner only", async () => {
  const a = await unpaid()
  assert.equal((await paymentState(a.userId, a.number))?.outcome, "waiting")
  assert.equal(await paymentState("someone-else", a.number), null)
  await completePayment(a.paymentId, true, bank().provider)
  assert.equal((await paymentState(a.userId, a.number))?.outcome, "paid")
  const failed = await unpaid()
  await completePayment(failed.paymentId, false, bank().provider)
  assert.deepEqual([(await paymentState(failed.userId, failed.number))?.outcome, (await paymentState(failed.userId, failed.number))?.code], ["failed", "3DS"])
})

test("a card refused before the bank page fails the order, unless money is being taken", async () => {
  const a = await unpaid()
  await failOrder(a.orderId)
  assert.equal((await orderRow(a.orderId)).status, "failed")

  const busy = await unpaid()
  await completePayment(busy.paymentId, true, bank({ complete: "unreachable" }).provider)
  await failOrder(busy.orderId)
  assert.equal((await orderRow(busy.orderId)).status, "awaiting_payment")
})

// the browser never came back: iyzico knows the bank page was passed, we only know the attempt started
test("a customer who passed the bank page and never came back is charged by the sweep, once", async () => {
  const a = await unpaid()
  await age(a.orderId, 3)
  const fake = bank({ lookup: "approved" })
  const found = await sweepUnpaid(fake.provider)
  assert.deepEqual(found.filter((r) => r.orderId === a.orderId).map((r) => [r.outcome, r.first]), [["paid", true]])
  assert.equal((await orderRow(a.orderId)).status, "paid")
  // the return arrives late after all
  const calls = fake.calls.complete
  assert.equal((await completePayment(a.paymentId, true, fake.provider)).outcome, "paid")
  assert.equal(fake.calls.complete, calls)
})

test("nobody is charged while they may still be on the way back, after the 30 minutes, or for a page they did not pass", async () => {
  const young = await unpaid()
  const late = await unpaid()
  const unpassed = await unpaid()
  await age(late.orderId)
  await age(unpassed.orderId, 3)
  const passed = bank({ lookup: "approved" })
  assert.equal((await checkPayment(young.paymentId, passed.provider)).outcome, "waiting")
  assert.equal((await checkPayment(late.paymentId, passed.provider)).outcome, "waiting")
  assert.equal((await checkPayment(unpassed.paymentId, bank({ lookup: "open" }).provider)).outcome, "waiting")
  assert.equal(passed.calls.complete, 0)
  await sweepUnpaid(bank({ lookup: "open" }).provider)
  assert.deepEqual([(await orderRow(young.orderId)).status, (await orderRow(late.orderId)).status, (await orderRow(unpassed.orderId)).status], ["awaiting_payment", "expired", "awaiting_payment"])
})

test("taking the money is tried again when it never reached iyzico", async () => {
  const a = await unpaid()
  await completePayment(a.paymentId, true, bank({ complete: "unreachable" }).provider)
  await age(a.orderId, 3)
  assert.deepEqual([(await checkPayment(a.paymentId, bank({ lookup: "approved" }).provider)).outcome, (await orderRow(a.orderId)).status], ["paid", "paid"])
})

test("asking about an unknown or settled attempt asks iyzico nothing, and no answer is an error", async () => {
  const a = await unpaid()
  await completePayment(a.paymentId, true, bank().provider)
  const fake = bank()
  assert.equal((await checkPayment("nobody", fake.provider)).outcome, "unknown")
  assert.equal((await checkPayment(a.paymentId, fake.provider)).outcome, "paid")
  assert.equal(fake.calls.lookup, 0)
  const b = await unpaid()
  await age(b.orderId, 3)
  await assert.rejects(checkPayment(b.paymentId, bank({ lookup: "unreachable" }).provider), /no answer/)
})

test("old attempts nobody can answer for do not crowd out the others", async (t) => {
  t.mock.method(console, "error", () => {})
  const stuck = await unpaid()
  await db.insert(payment).values(Array.from({ length: 50 }, () => ({ orderId: stuck.orderId, paymentId: randomUUID(), amount: "1.00", status: "authorizing" as const, createdAt: new Date(0), updatedAt: new Date(0) })))
  const a = await unpaid()
  await age(a.orderId, 3)
  const provider: PaymentProvider = {
    ...bank().provider,
    lookup: async (paymentId) => {
      if (paymentId !== a.paymentId) throw new Error("no answer")
      return { state: "approved" }
    },
  }
  await sweepUnpaid(provider)
  assert.equal((await orderRow(a.orderId)).status, "paid")
})

test("a return that names only the order is matched to its newest attempt still at the bank", async () => {
  const a = await unpaid()
  const second = randomUUID()
  await addPayment(a.orderId, second, (await orderRow(a.orderId)).total)
  assert.equal(await startedPaymentOf(a.orderId), second)
  assert.equal((await completePayment(second, false, bank().provider)).code, "3DS")
  assert.equal((await orderRow(a.orderId)).status, "failed")
  assert.equal(await startedPaymentOf(randomUUID()), null)
})

test("a failed bank check never closes an order whose money is being taken", async () => {
  const a = await unpaid()
  await completePayment(a.paymentId, true, bank({ complete: "unreachable" }).provider)
  const second = randomUUID()
  await addPayment(a.orderId, second, (await orderRow(a.orderId)).total)
  assert.equal((await completePayment(second, false, bank().provider)).outcome, "waiting")
  assert.equal((await orderRow(a.orderId)).status, "awaiting_payment")
  assert.deepEqual((await attempts(a.orderId)).sort(), ["authorizing", "failed"])
})
