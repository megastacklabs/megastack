import test from "node:test"
import assert from "node:assert/strict"
import { confirmRequest, DEMO_ITEMS, fieldMessages, itemName, lineTotals, orderListQuery, orderRequest, ORDER_STATUSES, roles } from "../src"

const buyer = { firstName: "Ayşe", lastName: "Yılmaz", phone: "0532 123 45 67", city: "İstanbul", address: "Moda Caddesi 1, daire 3" }
const request = { checkoutKey: "3b241101-e2bb-4255-8caf-4136c566a962", items: [{ id: DEMO_ITEMS[0].id, qty: 2 }], buyer, locale: "en" }

test("an order request is read: the phone may be typed with spaces or Arabic digits", () => {
  const read = orderRequest.parse({ ...request, buyer: { ...buyer, phone: "٠٥٣٢ ١٢٣ ٤٥ ٦٧" } })
  assert.equal(read.buyer.phone, "05321234567")
  assert.deepEqual(orderRequest.parse(read), read)
})

test("the language of an order is one the app has, English when none is said", () => {
  assert.equal(orderRequest.parse({ ...request, locale: undefined }).locale, "en")
  assert.equal(orderRequest.safeParse({ ...request, locale: "xx" }).success, false)
  // @feature i18n
  assert.equal(orderRequest.parse({ ...request, locale: "tr" }).locale, "tr")
  assert.equal(itemName("starter", "tr"), "Başlangıç paketi")
  assert.equal(itemName("starter", "ar"), "باقة البداية")
  // @end
  // an item without words in a language is called by the English ones
  assert.equal(itemName("starter", "fr"), "Starter plan")
  assert.equal(itemName("no-such-item", "en"), "no-such-item")
})

test("an order has at least one item, of the shop's own list, in a sensible quantity", () => {
  const bad = (items: unknown) => orderRequest.safeParse({ ...request, items }).success
  assert.equal(bad([]), false)
  assert.equal(bad([{ id: "not-in-the-list", qty: 1 }]), false)
  assert.equal(bad([{ id: DEMO_ITEMS[0].id, qty: 0 }]), false)
  assert.equal(bad([{ id: DEMO_ITEMS[0].id, qty: 11 }]), false)
  assert.equal(bad([{ id: DEMO_ITEMS[0].id, qty: 1.5 }]), false)
  // no price comes from the browser: a price in the request is dropped
  const read = orderRequest.parse({ ...request, items: [{ id: DEMO_ITEMS[0].id, qty: 1, price: "0.01" }] })
  assert.deepEqual(read.items, [{ id: DEMO_ITEMS[0].id, qty: 1 }])
})

test("each wrong buyer field is refused under its own name", () => {
  const why = (more: Record<string, string>) => {
    const result = orderRequest.safeParse({ ...request, buyer: { ...buyer, ...more } })
    return result.success ? {} : Object.keys(fieldMessages(result.error))
  }
  assert.deepEqual(why({ firstName: " " }), ["buyer"])
  assert.deepEqual(why({ phone: "123" }), ["buyer"])
  assert.deepEqual(why({ address: "x" }), ["buyer"])
})

test("lines add up in whole kurus: the price is the shop's, the total is the sum", () => {
  assert.deepEqual(DEMO_ITEMS.map((item) => item.price).slice(0, 2), ["49.90", "149.00"])
  const { lines, total } = lineTotals([
    { id: DEMO_ITEMS[0].id, qty: 3 },
    { id: DEMO_ITEMS[1].id, qty: 1 },
  ])
  assert.deepEqual(
    lines.map((line) => [line.id, line.qty, line.unitPrice, line.lineTotal]),
    [
      [DEMO_ITEMS[0].id, 3, "49.90", "149.70"],
      [DEMO_ITEMS[1].id, 1, "149.00", "149.00"],
    ]
  )
  assert.equal(total, "298.70")
  // the same item twice is one line: iyzico's basket wants each id once
  const twice = lineTotals([
    { id: DEMO_ITEMS[0].id, qty: 1 },
    { id: DEMO_ITEMS[0].id, qty: 2 },
  ])
  assert.deepEqual(twice.lines.map((line) => [line.qty, line.lineTotal]), [[3, "149.70"]])
})

test("money moves only on a request that says so", () => {
  assert.equal(confirmRequest.safeParse({ confirm: true }).success, true)
  for (const body of [{}, { confirm: "true" }, { confirm: false }, { confirm: 1 }]) assert.equal(confirmRequest.safeParse(body).success, false)
})

test("an order is in one of five states", () => {
  assert.deepEqual([...ORDER_STATUSES], ["awaiting_payment", "paid", "failed", "expired", "refunded"])
})

test("only staff give money back: an ordinary user may not even read every order", () => {
  assert.equal(roles.admin.authorize({ order: ["read", "refund"] }).success, true)
  assert.equal(roles.user.authorize({ order: ["read"] }).success, false)
  assert.equal(roles.user.authorize({ order: ["refund"] }).success, false)
})

test("the admin's list takes its page, sort and search from the address, with safe defaults", () => {
  assert.deepEqual(orderListQuery.parse({}), { page: 1, pageSize: 10, sort: "createdAt", dir: "desc" })
  assert.deepEqual(orderListQuery.parse({ page: "3", pageSize: "50", sort: "total", dir: "asc", q: " 10005 " }), { page: 3, pageSize: 50, sort: "total", dir: "asc", q: "10005" })
  for (const bad of [{ page: "0" }, { pageSize: "101" }, { sort: "email" }, { dir: "up" }, { q: "x".repeat(101) }]) assert.equal(orderListQuery.safeParse(bad).success, false)
})
