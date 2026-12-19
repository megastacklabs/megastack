import test, { after } from "node:test"
import assert from "node:assert/strict"
import { createHmac, randomInt, randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { DEMO_ITEMS } from "@workspace/contracts"
import { db, schema } from "@workspace/db"
import { createIyzico } from "@workspace/payments"
import { app } from "../src/app"
import { auth } from "../src/lib/auth"
import { env } from "../src/lib/env"
import { gateway } from "../src/lib/payments"
import { redis } from "../src/lib/redis"

if (!new URL(env.DATABASE_URL).pathname.endsWith("_test")) throw new Error("Run these with `pnpm test`: this is not a test database")

// left open, the test run would never end
after(async () => {
  redis.disconnect()
  await db.$client.end()
})

const config = { apiKey: "sandbox-key", secretKey: "sandbox-secret", baseUrl: "https://iyzico.test" }
const hmac = (text: string) => createHmac("sha256", config.secretKey).update(text).digest("hex")
/** iyzico signs amounts without their trailing zeros. */
const short = (value: unknown) => (String(value).includes(".") ? String(value).replace(/0+$/, "").replace(/\.$/, "") : String(value))

/** iyzico's payment numbers never repeat, and the database's rule against that holds across all these tests. */
let paymentNumber = Date.now()

/** A stand-in for iyzico's server. The API talks to the REAL client (its signing and reading), over this instead of the internet. */
const NO_FUNDS_CARD = "4111111111111129"

function fakeIyzico({ down = false } = {}) {
  const started = new Map<string, { orderId: string; amount: string; items: { id: string; price: string }[]; card: Record<string, string> }>()
  const refunds: Record<string, string>[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    if (down) throw new Error("connect ETIMEDOUT")
    const path = new URL(url).pathname
    const body = init.body ? JSON.parse(String(init.body)) : {}
    const answer = (value: unknown) => new Response(JSON.stringify(value))
    if (path === "/payment/3dsecure/initialize") {
      if (body.paymentCard.cardNumber === NO_FUNDS_CARD) return answer({ status: "failure", errorCode: "10051", errorMessage: "Not sufficient funds" })
      const paymentId = String(paymentNumber++)
      started.set(paymentId, { orderId: body.basketId, amount: body.price, items: body.basketItems, card: body.paymentCard })
      return answer({ status: "success", paymentId, conversationId: body.conversationId, threeDSHtmlContent: Buffer.from("<form>the bank</form>").toString("base64"), signature: hmac(`${paymentId}:${body.conversationId}`) })
    }
    if (path === "/payment/iyzipos/installment") {
      return answer({ status: "success", installmentDetails: [{ bankName: "Akbank", cardFamilyName: "Axess", cardAssociation: "MASTER_CARD", cardType: "CREDIT_CARD" }] })
    }
    if (path === "/payment/v2/3dsecure/auth") {
      const { orderId, amount, items } = started.get(body.paymentId)!
      return answer({
        status: "success",
        fraudStatus: 1,
        paymentId: body.paymentId,
        currency: "TRY",
        basketId: orderId,
        conversationId: orderId,
        price: amount,
        paidPrice: amount,
        itemTransactions: items.map((item, i) => ({ itemId: item.id, paymentTransactionId: `t-${body.paymentId}-${i}`, paidPrice: Number(item.price) })),
        signature: hmac(`${body.paymentId}:TRY:${orderId}:${orderId}:${short(amount)}:${short(amount)}`),
      })
    }
    if (path === "/payment/refund") {
      refunds.push(body)
      const paymentId = String(body.paymentTransactionId).split("-")[1]
      return answer({ status: "success", paymentId, price: body.price, currency: "TRY", conversationId: body.conversationId, signature: hmac(`${paymentId}:${short(body.price)}:TRY:${body.conversationId}`) })
    }
    throw new Error(`the fake iyzico does not know ${path}`)
  }) as unknown as typeof fetch
  return { client: createIyzico(config, fetcher), started, refunds }
}

/** The bank's return, as iyzico signs it. */
function bankReturn(paymentId: string, orderId: string, more: Record<string, string> = {}) {
  const fields = { status: "success", paymentId, conversationData: "", conversationId: orderId, mdStatus: "1", ...more }
  return new URLSearchParams({ ...fields, signature: hmac([fields.conversationData, fields.conversationId, fields.mdStatus, fields.paymentId, fields.status].join(":")) })
}

/** What the Node server would tell the app about the connection. */
const connection = () => ({ incoming: { socket: { remoteAddress: `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}` } } })

/** An account made straight in the database, signed in. Returns its cookie. */
async function signedInAs(role: "user" | "admin" = "user") {
  const password = `pw-${randomUUID()}`
  const id = randomUUID()
  const email = `${id}@example.com`
  const { password: hasher } = await auth.$context
  await db.insert(schema.user).values({ id, email, name: "Someone", emailVerified: true, role })
  await db.insert(schema.account).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hasher.hash(password) })
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
  assert.equal(response.status, 200, "the account can sign in")
  return { id, cookie: response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ") }
}

/** An answer's JSON, loosely typed: each test asserts the parts it cares about. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const read = async (response: Response | Promise<Response>): Promise<any> => (await response).json()

type Init = { method?: string; cookie?: string; json?: unknown; form?: URLSearchParams }
const call = (path: string, { method = "GET", cookie, json, form }: Init = {}) =>
  app.request(
    path,
    {
      method: json !== undefined || form ? "POST" : method,
      headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}), ...(cookie ? { cookie } : {}) },
      body: json !== undefined ? JSON.stringify(json) : form?.toString(),
    },
    connection()
  )

const card = { holder: "Ayşe Yılmaz", number: "5528790000000008", expiry: "12/30", cvc: "123" }
const buyer = { firstName: "Ayşe", lastName: "Yılmaz", phone: "05321234567", city: "İstanbul", address: "Moda Caddesi 1, daire 3" }
const orderBody = (qty = 2) => ({ checkoutKey: randomUUID(), items: [{ id: DEMO_ITEMS[0].id, qty }], buyer, locale: "en" })

/** Runs `fn` with this iyzico (or none) behind the API, and puts the old one back. */
async function withGateway<T>(client: typeof gateway.iyzico, fn: () => Promise<T>): Promise<T> {
  const before = gateway.iyzico
  gateway.iyzico = client
  try {
    return await fn()
  } finally {
    gateway.iyzico = before
  }
}

test("everything about orders needs a person; refunding and the admin's list need an admin", async () => {
  const id = randomUUID()
  for (const [path, init] of [
    ["/api/v1/orders", {}],
    ["/api/v1/orders", { json: orderBody() }],
    ["/api/v1/orders/10001", {}],
    ["/api/v1/orders/10001/payment", {}],
    ["/api/v1/orders/10001/pay", { json: { card } }],
    ["/api/v1/admin/orders", {}],
    [`/api/v1/admin/orders/${id}/refund`, { json: { confirm: true } }],
  ] as const)
    assert.equal((await call(path, init)).status, 401, path)
  const person = await signedInAs()
  assert.equal((await call("/api/v1/admin/orders", { cookie: person.cookie })).status, 403)
  assert.equal((await call(`/api/v1/admin/orders/${id}/refund`, { cookie: person.cookie, json: { confirm: true } })).status, 403)
})

test("an order is made at the shop's prices, the same key is the same order, and only its owner sees it", async () => {
  const me = await signedInAs()
  const body = orderBody(2)
  const first = await call("/api/v1/orders", { cookie: me.cookie, json: body })
  assert.equal(first.status, 201)
  const made = await read(first)
  assert.deepEqual([made.total, made.status, made.items.length], ["99.80", "awaiting_payment", 1])
  // nothing internal goes out
  assert.deepEqual(["userId", "checkoutKey"].filter((key) => key in made), [])
  assert.equal((await read(await call("/api/v1/orders", { cookie: me.cookie, json: body }))).number, made.number)

  assert.equal((await read(await call(`/api/v1/orders/${made.number}`, { cookie: me.cookie }))).total, "99.80")
  const other = await signedInAs()
  assert.equal((await call(`/api/v1/orders/${made.number}`, { cookie: other.cookie })).status, 404)
  assert.equal((await call(`/api/v1/orders/${made.number}/payment`, { cookie: other.cookie })).status, 404)
  assert.deepEqual((await read(await call("/api/v1/orders", { cookie: me.cookie }))).map((row: { number: number }) => row.number), [made.number])
  // the key of someone else's order opens nothing
  assert.deepEqual([(await call("/api/v1/orders", { cookie: other.cookie, json: body })).status, (await read(await call("/api/v1/orders", { cookie: other.cookie, json: body }))).code], [409, "ORDER_CLOSED"])
})

test("a price sent by the browser is ignored, and a bad order says which field is wrong", async () => {
  const me = await signedInAs()
  const made = await read(call("/api/v1/orders", { cookie: me.cookie, json: { ...orderBody(1), items: [{ id: DEMO_ITEMS[0].id, qty: 1, price: "0.01" }] } }))
  assert.equal(made.total, "49.90")
  const bad = await call("/api/v1/orders", { cookie: me.cookie, json: { ...orderBody(), buyer: { ...buyer, phone: "123" } } })
  const answer = await read(bad)
  assert.deepEqual([bad.status, answer.code, Object.keys(answer.fields)], [400, "VALIDATION_FAILED", ["buyer"]])
})

test("paying: a bad card is refused under its field, and without keys the API says so", async () => {
  const me = await signedInAs()
  const made = await read(call("/api/v1/orders", { cookie: me.cookie, json: orderBody() }))
  const pay = (body: unknown) => call(`/api/v1/orders/${made.number}/pay`, { cookie: me.cookie, json: body })
  await withGateway(null, async () => {
    const bad = await pay({ card: { ...card, number: "5528790000000009" } })
    assert.deepEqual([bad.status, Object.keys((await read(bad)).fields)], [400, ["card"]])
    const none = await pay({ card })
    assert.deepEqual([none.status, (await read(none)).code], [503, "PAYMENT_UNAVAILABLE"])
  })
})

test("a person orders, pays at the bank, and an admin gives the money back", async (t) => {
  const iyzico = fakeIyzico()
  const logged: string[] = []
  for (const level of ["log", "info", "warn", "error", "debug"] as const) t.mock.method(console, level, (...args: unknown[]) => void logged.push(args.map(String).join(" ")))

  const me = await signedInAs()
  const staff = await signedInAs("admin")
  const made = await read(call("/api/v1/orders", { cookie: me.cookie, json: orderBody(3) }))
  const page = `${env.WEB_URL}/orders/${made.number}`
  const [row] = await db.select().from(schema.order).where(eq(schema.order.number, made.number))
  const orderId = row!.id

  await withGateway(iyzico.client, async () => {
    // the browser posts the card to the API, and gets the bank's page
    const paying = await call(`/api/v1/orders/${made.number}/pay`, { cookie: me.cookie, json: { card } })
    assert.equal(paying.status, 200)
    assert.deepEqual(await read(paying), { html: "<form>the bank</form>" })
    // the card went on to iyzico, and nowhere else
    const [paymentId, sent] = [...iyzico.started][0]!
    assert.equal(sent.card.cardNumber, card.number)
    assert.deepEqual(sent.items.map((item) => item.price), ["149.70"])
    assert.deepEqual(logged.filter((line) => line.includes(card.number)), [], "the card number is never logged")
    assert.equal((await read(await call(`/api/v1/orders/${made.number}/payment`, { cookie: me.cookie }))).state, "waiting")

    // a return that iyzico did not sign changes nothing
    const forged = await call("/api/v1/payments/iyzico/callback", { form: new URLSearchParams({ ...Object.fromEntries(bankReturn(paymentId, orderId)), signature: "nope" }) })
    assert.deepEqual([forged.status, forged.headers.get("location")], [303, env.WEB_URL])
    assert.equal((await read(await call(`/api/v1/orders/${made.number}`, { cookie: me.cookie }))).status, "awaiting_payment")

    // the signed return takes the money, once
    const back = await call("/api/v1/payments/iyzico/callback", { form: bankReturn(paymentId, orderId) })
    assert.deepEqual([back.status, back.headers.get("location")], [303, page])
    assert.equal((await read(await call(`/api/v1/orders/${made.number}`, { cookie: me.cookie }))).status, "paid")
    assert.equal((await read(await call(`/api/v1/orders/${made.number}/payment`, { cookie: me.cookie }))).state, "paid")
    await call("/api/v1/payments/iyzico/callback", { form: bankReturn(paymentId, orderId) })
    // a paid order is not paid again
    assert.equal((await call(`/api/v1/orders/${made.number}/pay`, { cookie: me.cookie, json: { card } })).status, 404)

    // the webhook is believed for nothing, and answers 2xx for what it cannot use
    assert.equal((await call("/api/v1/payments/iyzico/webhook", { json: { paymentId } })).status, 200)
    assert.equal((await call("/api/v1/payments/iyzico/webhook", { json: { paymentId: "nobody" } })).status, 200)
    assert.equal((await call("/api/v1/payments/iyzico/webhook", { json: { nothing: true } })).status, 400)

    // only an admin lists every order and gives the money back, and only with `confirm`
    const list = await read(call(`/api/v1/admin/orders?q=${made.number}`, { cookie: staff.cookie }))
    assert.deepEqual(list.rows.map((found: { id: string }) => found.id), [orderId])
    const refund = (init: Init) => call(`/api/v1/admin/orders/${orderId}/refund`, init)
    assert.equal((await refund({ cookie: me.cookie, json: { confirm: true } })).status, 403)
    assert.equal((await refund({ cookie: staff.cookie, json: {} })).status, 400)
    assert.equal(iyzico.refunds.length, 0)
    assert.deepEqual([(await refund({ cookie: staff.cookie, json: { confirm: true } })).status], [200])
    assert.deepEqual(iyzico.refunds.map((one) => [one.paymentTransactionId, one.price]), [[`t-${paymentId}-0`, "149.70"]])
    const [done] = await db.select().from(schema.refund).where(eq(schema.refund.orderId, orderId))
    assert.deepEqual([done!.status, done!.amount], ["sent", "149.70"])
    assert.equal((await read(await call(`/api/v1/orders/${made.number}`, { cookie: me.cookie }))).status, "refunded")
    // and once only
    assert.equal((await refund({ cookie: staff.cookie, json: { confirm: true } })).status, 409)
    assert.equal(iyzico.refunds.length, 1)
    assert.equal((await call(`/api/v1/admin/orders/${randomUUID()}/refund`, { cookie: staff.cookie, json: { confirm: true } })).status, 404)
  })
})

test("a card the bank refuses says why and closes the order; no answer from iyzico says so and leaves it open", async (t) => {
  t.mock.method(console, "warn", () => {})
  t.mock.method(console, "error", () => {})
  const me = await signedInAs()
  const refused = await read(call("/api/v1/orders", { cookie: me.cookie, json: orderBody() }))
  const silent = await read(call("/api/v1/orders", { cookie: me.cookie, json: orderBody() }))
  const pay = (number: number, number16 = card.number) => call(`/api/v1/orders/${number}/pay`, { cookie: me.cookie, json: { card: { ...card, number: number16 } } })

  await withGateway(fakeIyzico().client, async () => {
    const declined = await pay(refused.number, NO_FUNDS_CARD)
    assert.deepEqual([declined.status, (await read(declined)).code], [422, "CARD_NO_FUNDS"])
    assert.equal((await read(call(`/api/v1/orders/${refused.number}`, { cookie: me.cookie }))).status, "failed")
    // a closed order cannot be tried again
    assert.equal((await pay(refused.number)).status, 404)
  })
  await withGateway(fakeIyzico({ down: true }).client, async () => {
    const lost = await pay(silent.number)
    assert.deepEqual([lost.status, (await read(lost)).code], [503, "PAYMENT_UNAVAILABLE"])
    assert.equal((await read(call(`/api/v1/orders/${silent.number}`, { cookie: me.cookie }))).status, "awaiting_payment")
  })
})

test("what the first digits of a card say: for a signed-in person, six or eight digits only, nothing without keys", async (t) => {
  t.mock.method(console, "warn", () => {})
  const me = await signedInAs()
  const ask = (bin: unknown) => call("/api/v1/cards/info", { cookie: me.cookie, json: { bin } })
  assert.equal((await call("/api/v1/cards/info", { json: { bin: "552879" } })).status, 401)
  await withGateway(fakeIyzico().client, async () => {
    assert.deepEqual(await read(ask("55287900")), { bank: "Akbank", family: "Axess", scheme: "MASTER_CARD", type: "CREDIT_CARD" })
    // a whole card number is never passed on: it is refused
    assert.equal((await ask(card.number)).status, 400)
  })
  await withGateway(null, async () => assert.equal((await ask("552879")).status, 503))
  await withGateway(fakeIyzico({ down: true }).client, async () => assert.equal((await ask("552879")).status, 503))
})

test("a bank check that failed names only the order, and closes it without charging", async () => {
  const iyzico = fakeIyzico()
  const me = await signedInAs()
  const made = await read(call("/api/v1/orders", { cookie: me.cookie, json: orderBody() }))
  const [row] = await db.select().from(schema.order).where(eq(schema.order.number, made.number))
  await withGateway(iyzico.client, async () => {
    await call(`/api/v1/orders/${made.number}/pay`, { cookie: me.cookie, json: { card } })
    const back = await call("/api/v1/payments/iyzico/callback", { form: bankReturn("", row!.id, { status: "failure", mdStatus: "0" }) })
    assert.equal(back.headers.get("location"), `${env.WEB_URL}/orders/${made.number}?payment=failed&reason=BANK_CHECK_FAILED`)
    assert.deepEqual(await read(call(`/api/v1/orders/${made.number}/payment`, { cookie: me.cookie })), { state: "failed", reason: "BANK_CHECK_FAILED" })
    const [attempt] = await db.select().from(schema.payment).where(and(eq(schema.payment.orderId, row!.id)))
    assert.deepEqual([attempt!.status, attempt!.errorCode], ["failed", "3DS"])
  })
})

test("card tries are slowed: the eleventh in ten minutes is refused", async () => {
  const me = await signedInAs()
  const answers: number[] = []
  for (let i = 0; i < 11; i++) answers.push((await call("/api/v1/orders/10001/pay", { cookie: me.cookie, json: { card } })).status)
  assert.deepEqual(answers, [...Array(10).fill(404), 429])
})
