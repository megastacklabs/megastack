import test from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { createIyzico, iyzicoFromEnv, IyzicoUnreachable, type StartPayment } from "../src/index"

const config = { apiKey: "sandbox-key", secretKey: "sandbox-secret", baseUrl: "https://iyzico.test" }
const hmac = (text: string) => createHmac("sha256", config.secretKey).update(text).digest("hex")

/** A stand-in for iyzico: remembers what was sent and answers every call with `answer`. */
function fake(answer: unknown) {
  const sent: { url: string; method: string; headers: Record<string, string>; body: string }[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    sent.push({ url, method: String(init.method), headers: init.headers as Record<string, string>, body: String(init.body) })
    return new Response(typeof answer === "string" ? answer : JSON.stringify(answer))
  }) as unknown as typeof fetch
  return { sent, client: createIyzico(config, fetcher) }
}

/** The answer for a taken payment of ten and a half lira: amounts signed without their trailing zeros. */
const taken = (more: Record<string, unknown> = {}) => ({
  status: "success",
  fraudStatus: 1,
  paymentId: "123",
  currency: "TRY",
  basketId: "order-1",
  conversationId: "order-1",
  price: "10.50",
  paidPrice: "10.50",
  itemTransactions: [{ itemId: "line-1", paymentTransactionId: "t-1", paidPrice: 10.5 }],
  signature: hmac("123:TRY:order-1:order-1:10.5:10.5"),
  ...more,
})
const paid = { state: "paid", paymentId: "123", amount: "10.50", orderId: "order-1", items: [{ itemId: "line-1", transactionId: "t-1", amount: "10.50" }] }
const finish = { paymentId: "123", orderId: "order-1", amount: "10.50" }

test("a request is signed over its random key, path and body", async () => {
  const { sent, client } = fake(taken())
  await client.lookup("123")
  const { url, headers, body } = sent[0]!
  const random = headers["x-iyzi-rnd"]!
  assert.equal(url, config.baseUrl + "/payment/detail")
  assert.equal(
    Buffer.from(headers.Authorization!.replace("IYZWSv2 ", ""), "base64").toString(),
    `apiKey:sandbox-key&randomKey:${random}&signature:${hmac(random + "/payment/detail" + body)}`
  )
})

test("taking the money sends the order's amount and reads the payment, with two decimals", async () => {
  const { sent, client } = fake(taken())
  assert.deepEqual(await client.complete(finish), paid)
  assert.equal(sent[0]!.url, config.baseUrl + "/payment/v2/3dsecure/auth")
  const body = JSON.parse(sent[0]!.body)
  assert.deepEqual([body.paymentId, body.paidPrice, body.basketId, body.currency], ["123", "10.50", "order-1", "TRY"])
  assert.deepEqual(await fake(taken({ paymentStatus: "SUCCESS" })).client.lookup("123"), paid)
})

test("an answer that was changed on the way is refused", async () => {
  await assert.rejects(fake(taken({ paidPrice: "1.00" })).client.complete(finish), /signature/)
  await assert.rejects(fake(taken({ signature: undefined, paymentStatus: "SUCCESS" })).client.lookup("123"), /signature/)
  await assert.rejects(fake(taken({ signature: undefined, paymentStatus: "CALLBACK_THREEDS", mdStatus: 1 })).client.lookup("123"), /signature/)
})

test("refused by the bank, held for a fraud check, and rejected by it", async () => {
  const state = async (answer: unknown) => (await fake(answer).client.complete(finish)).state
  assert.deepEqual(await fake({ status: "failure", errorCode: "10051" }).client.complete(finish), { state: "failed", code: "10051" })
  assert.equal(await state(taken({ fraudStatus: 0 })), "review")
  assert.equal(await state(taken({ fraudStatus: -1 })), "failed")
})

// what the sandbox really answered on 2026-12-12: "success", with amounts and a good signature, before anybody paid
test("a lookup says paid only when the payment status says so", async () => {
  const state = async (more: Record<string, unknown>) => (await fake(taken(more)).client.lookup("123")).state
  assert.equal(await state({ paymentStatus: "INIT_THREEDS", itemTransactions: [] }), "open")
  // the bank page was passed and nobody took the money yet (what the sandbox answered on 2026-12-12)
  assert.equal(await state({ paymentStatus: "CALLBACK_THREEDS", mdStatus: 1 }), "approved")
  assert.equal(await state({ paymentStatus: "CALLBACK_THREEDS", mdStatus: 0 }), "open")
  assert.equal(await state({ paymentStatus: undefined }), "open")
  assert.equal(await state({ paymentStatus: "FAILURE" }), "failed")
  await assert.rejects(fake({ status: "failure", errorCode: "1001" }).client.lookup("123"), IyzicoUnreachable)
  // a declined payment is asked about: "failure" AND a payment status
  assert.deepEqual(await fake({ status: "failure", errorCode: "10051", paymentStatus: "FAILURE" }).client.lookup("123"), { state: "failed", code: "10051" })
})

test("no answer, or not an answer, says the outcome is unknown", async () => {
  await assert.rejects(fake("<html>Bad gateway</html>").client.complete(finish), IyzicoUnreachable)
  const down = createIyzico(config, (async () => {
    throw new TypeError("fetch failed")
  }) as unknown as typeof fetch)
  await assert.rejects(down.lookup("123"), IyzicoUnreachable)
})

const start: StartPayment = {
  orderId: "order-1",
  amount: "90.40",
  locale: "tr",
  callbackUrl: "https://api.example.test/callback",
  card: { holder: "Ayşe Yılmaz", number: "5528790000000008", expiry: "12/30", cvc: "123" },
  buyer: { id: "u1", firstName: "Ayşe", lastName: "Yılmaz", email: "a@example.test", phone: "05321234567", address: "Moda Cd. 1/2", city: "İstanbul" },
  items: [
    { id: "line-1", name: "Dress", price: "10.50" },
    { id: "free", name: "Gift", price: "0.00" },
    { id: "extra", name: "Extra", price: "79.90" },
  ],
}

test("starting a payment sends the card and the basket, and gives back the bank's page", async () => {
  const page = "<form>Ödeme</form>"
  const { sent, client } = fake({ status: "success", paymentId: "123", conversationId: "order-1", threeDSHtmlContent: Buffer.from(page).toString("base64"), signature: hmac("123:order-1") })
  assert.deepEqual(await client.start(start), { ok: true, paymentId: "123", html: page })
  const body = JSON.parse(sent[0]!.body)
  assert.equal(sent[0]!.url, config.baseUrl + "/payment/3dsecure/initialize")
  assert.deepEqual([body.basketId, body.price, body.paidPrice, body.currency, body.locale, body.installment], ["order-1", "90.40", "90.40", "TRY", "tr", 1])
  assert.deepEqual(body.paymentCard, { cardHolderName: "Ayşe Yılmaz", cardNumber: "5528790000000008", expireMonth: "12", expireYear: "2030", cvc: "123" })
  // a line of nothing is left out: iyzico refuses it
  assert.deepEqual(body.basketItems.map((item: { id: string; price: string }) => [item.id, item.price]), [["line-1", "10.50"], ["extra", "79.90"]])
  // never asked of a customer: a fixed test value
  assert.deepEqual([body.buyer.gsmNumber, body.buyer.identityNumber], ["+905321234567", "11111111111"])
})

// what the sandbox answered for an email address it did not like: the reason is only in the message
test("a payment refused at the start comes back with its code and iyzico's reason", async () => {
  assert.deepEqual(await fake({ status: "failure", errorCode: "5", errorMessage: "email is invalid" }).client.start(start), { ok: false, code: "5", reason: "email is invalid" })
})

/** The browser's return from the bank, as iyzico signs it. */
const back = (more: Record<string, string> = {}) => {
  const fields = { status: "success", paymentId: "123", conversationData: "", conversationId: "order-1", mdStatus: "1", ...more }
  return { ...fields, signature: hmac([fields.conversationData, fields.conversationId, fields.mdStatus, fields.paymentId, fields.status].join(":")) }
}

test("the return from the bank counts only when iyzico signed it", () => {
  const { client } = fake({})
  assert.deepEqual(client.callback(back()), { paymentId: "123", orderId: "order-1", approved: true })
  assert.deepEqual(client.callback(back({ mdStatus: "0" })), { paymentId: "123", orderId: "order-1", approved: false })
  assert.deepEqual(client.callback(back({ status: "failure" })), { paymentId: "123", orderId: "order-1", approved: false })
  assert.equal(client.callback({ ...back(), paymentId: "999" }), null)
  assert.equal(client.callback({ status: "success", paymentId: "123", mdStatus: "1" }), null)
})

// what the sandbox posted on 2026-12-12 when the bank check failed: no payment id at all
test("a failed bank check names the order only", () => {
  const { client } = fake({})
  assert.deepEqual(client.callback(back({ status: "failure", mdStatus: "0", paymentId: "" })), { paymentId: "", orderId: "order-1", approved: false })
})

test("a refund is one line's amount; a refusal comes back with its code", async () => {
  const { sent, client } = fake({ status: "success", paymentId: "123", price: 10.5, currency: "TRY", conversationId: "r1", signature: hmac("123:10.5:TRY:r1") })
  assert.deepEqual(await client.refund({ transactionId: "t-1", amount: "10.50", ref: "r1" }), { ok: true })
  assert.deepEqual([JSON.parse(sent[0]!.body).paymentTransactionId, JSON.parse(sent[0]!.body).price], ["t-1", "10.50"])
  assert.deepEqual(await fake({ status: "failure", errorCode: "5093" }).client.refund({ transactionId: "t-1", amount: "10.50", ref: "r1" }), { ok: false, code: "5093" })
})

test("the refunds iyzico has done for a payment are read from its report, by our own references", async () => {
  const report = {
    status: "success",
    payments: [
      {
        paymentRefundStatus: "PARTIALLY_REFUNDED",
        itemTransactions: [
          { paymentTransactionId: "t-1", refunds: [{ refundConversationId: "r1", refundStatus: 1 }, { refundConversationId: "r-failed", refundStatus: 0 }] },
          { paymentTransactionId: "t-2", refunds: [] },
        ],
      },
    ],
  }
  const { sent, client } = fake(report)
  assert.deepEqual(await client.refunded("123"), { all: false, refs: ["r1"], unclear: ["r-failed"] })
  const { url, method, headers } = sent[0]!
  assert.equal(method, "GET")
  assert.equal(url, `${config.baseUrl}/v2/reporting/payment/details?paymentId=123`)
  // signed over the path alone: the question in the address is not part of it
  const authorization = Buffer.from(headers.Authorization!.replace("IYZWSv2 ", ""), "base64").toString()
  assert.match(authorization, new RegExp(`signature:${hmac(headers["x-iyzi-rnd"] + "/v2/reporting/payment/details")}$`))

  assert.equal((await fake({ status: "success", payments: [{ paymentRefundStatus: "TOTALLY_REFUNDED", itemTransactions: [] }] }).client.refunded("123")).all, true)
  // a payment it does not know has nothing done; an error says nothing at all
  assert.deepEqual(await fake({ status: "success", payments: [] }).client.refunded("123"), { all: false, refs: [], unclear: [] })
  await assert.rejects(fake({ status: "failure", errorCode: "1" }).client.refunded("123"), IyzicoUnreachable)
})

test("without keys there is no payment", () => {
  assert.equal(iyzicoFromEnv({}), null)
  assert.equal(iyzicoFromEnv({ IYZICO_API_KEY: "a", IYZICO_SECRET_KEY: "", IYZICO_BASE_URL: "https://iyzico.test" }), null)
  assert.notEqual(iyzicoFromEnv({ IYZICO_API_KEY: "a", IYZICO_SECRET_KEY: "b", IYZICO_BASE_URL: "https://iyzico.test" }), null)
  // no address given: the sandbox, so a forgotten line can never move real money
  assert.notEqual(iyzicoFromEnv({ IYZICO_API_KEY: "a", IYZICO_SECRET_KEY: "b" }), null)
})

test("the address is the sandbox unless one is set, so a forgotten line never moves real money", async () => {
  const urls: string[] = []
  const fetcher = (async (url: string) => {
    urls.push(url)
    return new Response("{}")
  }) as unknown as typeof fetch
  await iyzicoFromEnv({ IYZICO_API_KEY: "a", IYZICO_SECRET_KEY: "b" }, fetcher)!.lookup("1").catch(() => undefined)
  await iyzicoFromEnv({ IYZICO_API_KEY: "a", IYZICO_SECRET_KEY: "b", IYZICO_BASE_URL: "" }, fetcher)!.lookup("1").catch(() => undefined)
  await iyzicoFromEnv({ IYZICO_API_KEY: "a", IYZICO_SECRET_KEY: "b", IYZICO_BASE_URL: "https://api.iyzipay.com" }, fetcher)!.lookup("1").catch(() => undefined)
  assert.deepEqual(urls, ["https://sandbox-api.iyzipay.com/payment/detail", "https://sandbox-api.iyzipay.com/payment/detail", "https://api.iyzipay.com/payment/detail"])
})

/** What the instalment service answers about a card's first digits. */
const about = (more: Record<string, unknown> = {}) => ({
  status: "success",
  installmentDetails: [{ binNumber: "54003600", price: 100, cardType: "CREDIT_CARD", cardAssociation: "MASTER_CARD", cardFamilyName: "Bonus", bankName: "Garanti Bankası", ...more }],
})
const unknown = { bank: null, family: null, scheme: null, type: null }

test("the first digits tell the bank and the kind of card", async () => {
  const { sent, client } = fake(about())
  assert.deepEqual(await client.cardInfo("54003600"), { bank: "Garanti Bankası", family: "Bonus", scheme: "MASTER_CARD", type: "CREDIT_CARD" })
  assert.equal(sent[0]!.url, config.baseUrl + "/payment/iyzipos/installment")
  // the service wants a price; any one does, it is not used
  assert.deepEqual(JSON.parse(sent[0]!.body), { locale: "en", binNumber: "54003600", price: "100.00" })
})

test("an unknown card says nothing, and an error is not an answer", async () => {
  assert.deepEqual(await fake({ status: "success", installmentDetails: [] }).client.cardInfo("54000100"), unknown)
  assert.deepEqual(await fake({ status: "success", installmentDetails: [{ price: 1 }] }).client.cardInfo("54000100"), unknown)
  await assert.rejects(fake({ status: "failure", errorCode: "5066" }).client.cardInfo("54000100"), IyzicoUnreachable)
})
