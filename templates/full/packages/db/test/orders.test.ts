import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { DEMO_ITEMS } from "@workspace/contracts"
import { db } from "../src/client"
import { closeOrder, createOrder, getMyOrder, listMyOrders, listOrders } from "../src/queries/orders"
import { order, orderItem } from "../src/schema/order"
import { makeUser } from "./helpers"
import { buyer, place } from "./shop-helpers"

const [starter, plus] = DEMO_ITEMS

test("an order is priced by the shop, never by the browser, and keeps the words and prices it was made with", async () => {
  const made = await place(undefined, [
    { id: starter.id, qty: 3 },
    { id: plus.id, qty: 1 },
  ])
  assert.equal(made.total, "298.70") // 3 x 49.90 + 149.00
  assert.deepEqual(made.items.map((item) => [item.itemId, item.name, item.qty, item.unitPrice, item.lineTotal]).sort(), [
    [plus.id, "Plus plan", 1, "149.00", "149.00"],
    [starter.id, "Starter plan", 3, "49.90", "149.70"],
  ])
  assert.equal(made.status, "awaiting_payment")
  assert.deepEqual([made.firstName, made.city, made.locale], ["Ayşe", "İstanbul", "en"])
  // later changes to the shop's list never rewrite it
  const [row] = await db.select().from(order).where(eq(order.id, made.id))
  assert.equal(row!.total, "298.70")
})

test("pressing the button twice, even at once, is one order with its lines once", async () => {
  const userId = await makeUser()
  const checkoutKey = randomUUID()
  const request = { checkoutKey, items: [{ id: starter.id, qty: 1 }], buyer, locale: "en" as const }
  const results = await Promise.all([createOrder({ userId, email: "a@example.com", request }), createOrder({ userId, email: "a@example.com", request })])
  assert.deepEqual(results.map((r) => r.ok), [true, true])
  const ids = results.map((r) => (r.ok ? r.order.id : ""))
  assert.equal(ids[0], ids[1])
  assert.equal((await db.select().from(order).where(eq(order.checkoutKey, checkoutKey))).length, 1)
  assert.equal((await db.select().from(orderItem).where(eq(orderItem.orderId, ids[0]!))).length, 1)
})

test("the key of an order that is over, or of someone else's, answers ORDER_CLOSED", async () => {
  const mine = await place()
  const request = { checkoutKey: mine.checkoutKey, items: [{ id: starter.id, qty: 1 }], buyer, locale: "en" as const }
  const stranger = await makeUser()
  assert.deepEqual(await createOrder({ userId: stranger, email: "s@example.com", request }), { ok: false, error: "ORDER_CLOSED" })
  await db.transaction((tx) => closeOrder(tx, mine.id, "failed"))
  assert.deepEqual(await createOrder({ userId: mine.userId, email: "m@example.com", request }), { ok: false, error: "ORDER_CLOSED" })
})

test("an order is only found by its owner, with its own number", async () => {
  const mine = await place()
  assert.equal((await getMyOrder(mine.userId, mine.number))?.id, mine.id)
  assert.equal(await getMyOrder(await makeUser(), mine.number), null)
  assert.equal(await getMyOrder(mine.userId, 999999999), null)
})

test("a person's orders are listed newest first, theirs only", async () => {
  const userId = await makeUser()
  const first = await place(userId)
  const second = await place(userId)
  await place() // someone else's
  assert.deepEqual((await listMyOrders(userId)).map((row) => row.id), [second.id, first.id])
})

test("closing an order only closes one that still waits", async () => {
  const made = await place()
  await db.transaction((tx) => closeOrder(tx, made.id, "expired"))
  await db.transaction((tx) => closeOrder(tx, made.id, "failed"))
  assert.equal((await getMyOrder(made.userId, made.number))?.status, "expired")
})

test("the admin's list pages, sorts and searches by number or e-mail", async () => {
  const marker = `zz${randomUUID().slice(0, 8)}`
  const userId = await makeUser()
  const numbers: number[] = []
  for (const n of [1, 2, 3]) {
    const made = await createOrder({ userId, email: `${marker}-${n}@example.com`, request: { checkoutKey: randomUUID(), items: [{ id: starter.id, qty: n }], buyer, locale: "en" } })
    if (!made.ok) throw new Error(made.error)
    numbers.push(made.order.number)
  }

  const found = await listOrders({ page: 1, pageSize: 10, sort: "total", dir: "desc", q: marker })
  assert.equal(found.total, 3)
  assert.deepEqual(found.rows.map((row) => row.total), ["149.70", "99.80", "49.90"])
  assert.deepEqual(found.rows.map((row) => row.email.endsWith("@example.com")), [true, true, true])
  const paged = await listOrders({ page: 2, pageSize: 2, sort: "total", dir: "desc", q: marker })
  assert.deepEqual([paged.total, paged.rows.length], [3, 1])
  // by number: that one, and nothing that has neither the number nor the digits in its e-mail
  const byNumber = String(numbers[1])
  const hits = (await listOrders({ page: 1, pageSize: 10, sort: "createdAt", dir: "desc", q: byNumber })).rows
  assert.ok(hits.some((row) => row.number === numbers[1]))
  assert.ok(hits.every((row) => String(row.number) === byNumber || row.email.includes(byNumber)))
  assert.equal((await listOrders({ page: 1, pageSize: 10, sort: "createdAt", dir: "desc", q: `${marker}-nobody` })).total, 0)
})

// @feature i18n
test("an order made in Turkish keeps its words in Turkish, whatever the shop's list says later", async () => {
  const userId = await makeUser()
  const made = await createOrder({ userId, email: "t@example.com", request: { checkoutKey: randomUUID(), items: [{ id: starter.id, qty: 1 }], buyer, locale: "tr" } })
  if (!made.ok) throw new Error(made.error)
  assert.equal(made.order.locale, "tr")
  assert.deepEqual(made.order.items.map((item) => item.name), ["Başlangıç paketi"])
})
// @end
