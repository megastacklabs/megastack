/**
 * iyzico over plain HTTPS: sign, send, check the answer. No database here: what a result does to an order is in
 * `packages/db`. Only the API and the worker use this (they hold the keys). https://docs.iyzico.com/llms.txt
 *
 * Our own card form, then 3D Secure: `start` gives back the bank's page, the customer types the SMS code there, iyzico
 * sends the browser back (`callback`), and only `complete` takes the money. Never iyzico's hosted payment form.
 *
 * A card number passes through here on its way to iyzico: it is never stored and never logged (errors carry a message,
 * not the request). A real client has to meet PCI DSS: see the README.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"
import { fromKurus, toKurus, type CardInfo, type CardInput, type PaymentProvider, type PaymentResult } from "@workspace/contracts"

/** No answer, or not one we can read: what happened is NOT known. Never treat it as "not paid". */
export class IyzicoUnreachable extends Error {}

export type StartPayment = {
  orderId: string
  amount: string
  locale: "tr" | "en"
  callbackUrl: string
  card: CardInput
  buyer: { id: string; firstName: string; lastName: string; email: string; phone: string; address: string; city: string; ip?: string }
  /** The prices add up to `amount`; a line of "0.00" is left out (iyzico refuses it). */
  items: { id: string; name: string; price: string }[]
}

type Config = { apiKey: string; secretKey: string; baseUrl: string }
type Answer = Record<string, unknown>

const START = "/payment/3dsecure/initialize"
const COMPLETE = "/payment/v2/3dsecure/auth"
const LOOKUP = "/payment/detail"
const REFUND = "/payment/refund"
const INSTALLMENT = "/payment/iyzipos/installment"
const REPORT = "/v2/reporting/payment/details"
const SCHEMES = ["VISA", "MASTER_CARD", "AMERICAN_EXPRESS", "TROY"] as const

/** A value of iyzico's answer that is one we know, or null. */
const known = <T extends string>(value: unknown, list: readonly T[]) => (list.includes(value as T) ? (value as T) : null)
const textOf = (value: unknown) => (typeof value === "string" && value ? value : null)

/** iyzico signs amounts without trailing zeros: "10.50" is "10.5", "10.00" is "10". */
const short = (value: unknown) => {
  const text = String(value ?? "")
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text
}
/** ...and may send them that way: back to the shop's two decimals. */
const money = (value: unknown) => fromKurus(toKurus(short(value)))

export function createIyzico(config: Config, fetcher: typeof fetch = fetch) {
  const hmac = (text: string) => createHmac("sha256", config.secretKey).update(text).digest("hex")
  const signature = (values: unknown[]) => hmac(values.map((value) => String(value ?? "")).join(":"))

  /** `path` and the body are what is signed: the question in a GET's address is not. */
  async function send(method: string, path: string, body?: string, query = ""): Promise<Answer> {
    const random = randomUUID()
    const authorization = `apiKey:${config.apiKey}&randomKey:${random}&signature:${hmac(random + path + (body ?? ""))}`
    try {
      const response = await fetcher(config.baseUrl + path + query, {
        method,
        headers: { "content-type": "application/json", Authorization: `IYZWSv2 ${Buffer.from(authorization).toString("base64")}`, "x-iyzi-rnd": random },
        body,
        signal: AbortSignal.timeout(20_000),
      })
      return (await response.json()) as Answer
    } catch (error) {
      // the message only: the body can carry a card, and must never reach a log
      throw new IyzicoUnreachable(error instanceof Error ? error.message : "no answer")
    }
  }
  const post = (path: string, payload: Answer) => send("POST", path, JSON.stringify(payload))

  /** The answer must carry iyzico's signature over these values. */
  function signed(answer: Answer, values: unknown[]) {
    if (answer.signature !== signature(values)) throw new Error("iyzico answer with a wrong signature")
  }

  /** What iyzico signs in an answer about one payment. */
  const facts = (a: Answer) => [a.paymentId, a.currency, a.basketId, a.conversationId, short(a.paidPrice), short(a.price)]

  /** What an answer about a taken (or not taken) payment means. */
  function read(a: Answer): PaymentResult {
    signed(a, facts(a))
    if (a.fraudStatus === 0) return { state: "review" }
    if (a.fraudStatus !== 1) return { state: "failed", code: "FRAUD" }
    const items = (a.itemTransactions ?? []) as Answer[]
    return {
      state: "paid",
      paymentId: String(a.paymentId),
      amount: money(a.paidPrice),
      orderId: String(a.basketId),
      items: items.map((item) => ({ itemId: String(item.itemId), transactionId: String(item.paymentTransactionId), amount: money(item.paidPrice) })),
    }
  }

  return {
    /** What a card's first digits tell: its bank and its kind. Shown on the card form. */
    async cardInfo(bin: string): Promise<CardInfo> {
      // the service wants a price; any one does, it is not used
      const a = await post(INSTALLMENT, { locale: "en", binNumber: bin, price: "100.00" })
      if (a.status !== "success") throw new IyzicoUnreachable(`iyzico error ${String(a.errorCode)}`)
      const card = ((a.installmentDetails ?? []) as Answer[])[0] ?? {}
      return {
        bank: textOf(card.bankName),
        family: textOf(card.cardFamilyName),
        scheme: known(card.cardAssociation, SCHEMES),
        type: known(card.cardType, ["CREDIT_CARD", "DEBIT_CARD", "PREPAID_CARD"]),
      }
    },

    /** Sends the card to iyzico and gives back the bank's page (3D Secure). No money moves yet. */
    async start(input: StartPayment): Promise<{ ok: true; paymentId: string; html: string } | { ok: false; code: string; reason: string }> {
      const { buyer, card } = input
      const contactName = `${buyer.firstName} ${buyer.lastName}`
      const where = { address: buyer.address, city: buyer.city, country: "Turkey" }
      const [month, year] = card.expiry.split("/")
      const answer = await post(START, {
        locale: input.locale,
        conversationId: input.orderId,
        basketId: input.orderId,
        price: input.amount,
        paidPrice: input.amount,
        currency: "TRY",
        installment: 1,
        paymentChannel: "WEB",
        paymentGroup: "PRODUCT",
        callbackUrl: input.callbackUrl,
        paymentCard: { cardHolderName: card.holder, cardNumber: card.number, expireMonth: month, expireYear: `20${year}`, cvc: card.cvc },
        buyer: {
          id: buyer.id,
          name: buyer.firstName,
          surname: buyer.lastName,
          // iyzico requires one; we never ask a customer for it (a real client decides this with iyzico)
          identityNumber: "11111111111",
          email: buyer.email,
          gsmNumber: `+90${buyer.phone.slice(-10)}`,
          registrationAddress: buyer.address,
          city: buyer.city,
          country: "Turkey",
          ip: buyer.ip,
        },
        shippingAddress: { ...where, contactName },
        billingAddress: { ...where, contactName },
        basketItems: input.items.filter((item) => item.price !== "0.00").map((item) => ({ ...item, category1: "Shop", itemType: "PHYSICAL" })),
      })
      // the reason is for the log: it is about the card OR about the buyer's details, and only the words tell which
      if (answer.status !== "success") return { ok: false, code: String(answer.errorCode), reason: String(answer.errorMessage ?? "") }
      signed(answer, [answer.paymentId, answer.conversationId])
      return { ok: true, paymentId: String(answer.paymentId), html: Buffer.from(String(answer.threeDSHtmlContent), "base64").toString("utf8") }
    },

    /**
     * The browser's return from the bank. Null when iyzico did not sign it. A failed bank check comes with an EMPTY
     * payment id: `orderId` (our own conversation id) is all that names it then.
     */
    callback(fields: Record<string, unknown>): { paymentId: string; orderId: string; approved: boolean } | null {
      // anyone can post here: compared in constant time
      const expected = Buffer.from(signature([fields.conversationData, fields.conversationId, fields.mdStatus, fields.paymentId, fields.status]))
      const given = Buffer.from(String(fields.signature ?? ""))
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
      return { paymentId: String(fields.paymentId ?? ""), orderId: String(fields.conversationId), approved: fields.status === "success" && String(fields.mdStatus) === "1" }
    },

    async complete(input: { paymentId: string; orderId: string; amount: string }): Promise<PaymentResult> {
      const a = await post(COMPLETE, { locale: "en", paymentId: input.paymentId, conversationId: input.orderId, paidPrice: input.amount, basketId: input.orderId, currency: "TRY" })
      return a.status === "success" ? read(a) : { state: "failed", code: String(a.errorCode) }
    },

    async lookup(paymentId: string): Promise<PaymentResult> {
      const a = await post(LOOKUP, { locale: "en", paymentId })
      // a declined payment is answered with "failure" AND its payment status
      if (a.paymentStatus === "FAILURE") return { state: "failed", code: String(a.errorCode ?? "FAILURE") }
      // any other error says nothing about the money, so it must not let an order expire
      if (a.status !== "success") throw new IyzicoUnreachable(`iyzico error ${String(a.errorCode)}`)
      // "success" only means the question was answered: a payment nobody finished (INIT_THREEDS) is answered with its
      // amounts and a good signature too. Only paymentStatus says the money was taken.
      if (a.paymentStatus === "SUCCESS") return read(a)
      // the bank page was passed and `complete` never happened
      if (a.paymentStatus !== "CALLBACK_THREEDS" || Number(a.mdStatus) !== 1) return { state: "open" }
      signed(a, facts(a))
      return { state: "approved" }
    },

    async refund(input: { transactionId: string; amount: string; ref: string }) {
      const a = await post(REFUND, { locale: "en", conversationId: input.ref, paymentTransactionId: input.transactionId, price: input.amount, currency: "TRY" })
      if (a.status !== "success") return { ok: false as const, code: String(a.errorCode) }
      signed(a, [a.paymentId, short(a.price), a.currency, a.conversationId])
      return { ok: true as const }
    },

    /** What iyzico's report says was given back for a payment (it has no webhook for refunds, and signs no report). */
    async refunded(paymentId: string) {
      const a = await send("GET", REPORT, undefined, `?${new URLSearchParams({ paymentId })}`)
      if (a.status !== "success") throw new IyzicoUnreachable(`iyzico error ${String(a.errorCode)}`)
      const payments = (a.payments ?? []) as Answer[]
      const lines = payments.flatMap((found) => (found.itemTransactions ?? []) as Answer[])
      const listed = lines.flatMap((line) => (line.refunds ?? []) as Answer[])
      // 1 is done; what the other numbers mean is not written anywhere, so they are only "listed"
      const refs = (done: boolean) => listed.filter((one) => (one.refundStatus === 1) === done).map((one) => String(one.refundConversationId))
      return { all: payments.some((found) => found.paymentRefundStatus === "TOTALLY_REFUNDED"), refs: refs(true), unclear: refs(false) }
    },
  } satisfies PaymentProvider & Record<string, unknown>
}

export type Iyzico = ReturnType<typeof createIyzico>

/** The shop's iyzico from the environment, or null when no keys are set (then nothing can be paid). */
export function iyzicoFromEnv(env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch): Iyzico | null {
  const { IYZICO_API_KEY: apiKey, IYZICO_SECRET_KEY: secretKey, IYZICO_BASE_URL: baseUrl } = env
  // the sandbox unless told otherwise: a forgotten address never moves real money
  return apiKey && secretKey ? createIyzico({ apiKey, secretKey, baseUrl: baseUrl || "https://sandbox-api.iyzipay.com" }, fetcher) : null
}
