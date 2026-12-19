import * as z from "zod"
import { asciiDigits } from "./digits"
import { ErrorCode } from "./errors"

const digits = (v: string) => asciiDigits(v).replace(/[\s-]/g, "")

/** The check digit every card number carries: catches a mistyped digit before iyzico is asked. */
function luhn(number: string) {
  let sum = 0
  for (let i = 0; i < number.length; i++) {
    const n = Number(number[number.length - 1 - i]) * (i % 2 ? 2 : 1)
    sum += n > 9 ? n - 9 : n
  }
  return sum % 10 === 0
}

/** True while the month on the card is not over. */
function goodUntil(value: string) {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(value)
  if (!match) return false
  const now = new Date()
  return 2000 + Number(match[2]) > now.getUTCFullYear() || (2000 + Number(match[2]) === now.getUTCFullYear() && Number(match[1]) > now.getUTCMonth())
}

/**
 * A card, as typed. It is sent from the browser straight to the API and on to iyzico: never stored, never logged,
 * never through the web server. The result parses again unchanged (the form checks it, then the API checks it).
 */
export const cardInput = z.object({
  holder: z.string().trim().min(2, "CARD_NAME_INVALID").max(60, "CARD_NAME_INVALID"),
  number: z
    .string()
    .transform(digits)
    .refine((v) => /^\d{13,19}$/.test(v) && luhn(v), "CARD_NUMBER_INVALID"),
  expiry: z
    .string()
    .transform((v) => digits(v).replace(/^(\d{2})\/?(?:20)?(\d{2})$/, "$1/$2"))
    .refine(goodUntil, "CARD_EXPIRY_INVALID"),
  cvc: z
    .string()
    .transform(digits)
    .refine((v) => /^\d{3,4}$/.test(v), "CARD_CVC_INVALID"),
})
export type CardInput = z.infer<typeof cardInput>

/** What the browser posts to the API to pay an order. The amount is never sent: it is always the order's own. */
export const payRequest = z.object({ card: cardInput })

/** The number as printed on the card: groups of four, American Express 4-6-5. */
export function formatCardNumber(typed: string) {
  const value = digits(typed).replace(/\D/g, "").slice(0, 19)
  const groups = /^3[47]/.test(value) ? [value.slice(0, 4), value.slice(4, 10), value.slice(10, 15)] : (value.match(/.{1,4}/g) ?? [])
  return groups.filter(Boolean).join(" ")
}

/** Our own colours per card family: no bank logos or artwork. An unknown card stays neutral. */
export const CARD_COLOURS: Record<string, string> = {
  Bonus: "#047857",
  World: "#6d28d9",
  Maximum: "#be185d",
  Axess: "#b45309",
  Paraf: "#0369a1",
  CardFinans: "#4338ca",
  Advantage: "#c2410c",
}
export const CARD_NEUTRAL = "#27272a"
export const SCHEMES = { VISA: "VISA", MASTER_CARD: "Mastercard", AMERICAN_EXPRESS: "American Express", TROY: "TROY" }

/** What the picture of a card writes: the typed digits over the places still to fill, and the date. */
export function cardPicture(number: string, expiry: string) {
  const typed = formatCardNumber(number)
  const shown = typed + (/^3[47]/.test(typed) ? "•••• •••••• •••••" : "•••• •••• •••• ••••").slice(typed.length)
  const until = asciiDigits(expiry).replace(/\D/g, "")
  return { number: shown, until: `${until.slice(0, 2) || "MM"}/${(until.length === 6 ? until.slice(4) : until.slice(2, 4)) || "YY"}` }
}

/** The expiry date as typed, with the "/" put in: a phone's number keyboard has none. */
export function expiryTyped(typed: string) {
  const value = asciiDigits(typed).replace(/\D/g, "").slice(0, 6)
  return value.length > 2 ? `${value.slice(0, 2)}/${value.slice(2)}` : value
}

/** Where the caret goes in a regrouped number: just after the same count of digits as before. */
export function caretIn(formatted: string, digitsBefore: number) {
  let position = 0
  for (let seen = 0; seen < digitsBefore && position < formatted.length; position++) if (formatted[position] !== " ") seen++
  return position
}

/** What a card's first digits tell: shown on the card form. */
export type CardInfo = {
  bank: string | null
  family: string | null
  scheme: "VISA" | "MASTER_CARD" | "AMERICAN_EXPRESS" | "TROY" | null
  type: "CREDIT_CARD" | "DEBIT_CARD" | "PREPAID_CARD" | null
}

/** Asking about a card takes its first 6 or 8 digits only: a whole number is refused. */
export const cardInfoRequest = z.object({ bin: z.string().regex(/^\d{6}(\d{2})?$/, "CARD_NUMBER_INVALID") })

/**
 * The bank's refusals that help the person to be told (iyzico's codes). Lost, stolen, fraud and everything else stay
 * general on purpose: whoever holds the card may not be its owner.
 */
const REASONS: Record<string, ErrorCode> = {
  "10051": ErrorCode.CARD_NO_FUNDS,
  "10054": ErrorCode.CARD_EXPIRED,
  "10084": ErrorCode.CARD_CVC_WRONG,
  "10093": ErrorCode.CARD_ONLINE_CLOSED,
  "10005": ErrorCode.CARD_ASK_BANK,
  "10012": ErrorCode.CARD_ASK_BANK,
  "10057": ErrorCode.CARD_ASK_BANK,
  "10225": ErrorCode.CARD_ASK_BANK,
  "3DS": ErrorCode.BANK_CHECK_FAILED,
}
export const declineReason = (code: string): ErrorCode => REASONS[code] ?? ErrorCode.PAYMENT_DECLINED
/** Every answer `declineReason` can give. */
export const DECLINE_REASONS: ErrorCode[] = [ErrorCode.PAYMENT_DECLINED, ...new Set(Object.values(REASONS))]

/** What a client is told about a payment, once the person is back from the bank's page. */
export type PaymentState = { state: "paid" | "waiting" | "closed" } | { state: "failed"; reason: ErrorCode }

/** One line of a paid basket, with the id a refund of it needs. */
export type PaidItem = { itemId: string; transactionId: string; amount: string }

/** What the payment company says about one payment. `orderId` is the basket it was opened for. */
export type PaymentResult =
  | { state: "paid"; paymentId: string; amount: string; orderId: string; items: PaidItem[] }
  /** The bank page was passed and nobody took the money yet: `complete` may be called. */
  | { state: "approved" }
  /** Held by the fraud check: wait. */
  | { state: "review" }
  | { state: "failed"; code: string }
  /** The money was not taken (nobody finished the bank's page). */
  | { state: "open" }

/** What the queries need from a payment company. They are handed one, so tests use a fake. */
export type PaymentProvider = {
  /** 3D Secure, second half: takes the money of a payment the bank approved. */
  complete(input: { paymentId: string; orderId: string; amount: string }): Promise<PaymentResult>
  /** What happened to a payment, for when the answer to `complete` was lost. */
  lookup(paymentId: string): Promise<PaymentResult>
  refund(input: { transactionId: string; amount: string; ref: string }): Promise<{ ok: true } | { ok: false; code: string }>
  /**
   * The refunds the company lists for a payment, by the `ref` each was sent with: `refs` are done, `unclear` are listed
   * but not said to be done. `all` when nothing of the payment is left to give back.
   */
  refunded(paymentId: string): Promise<{ all: boolean; refs: string[]; unclear?: string[] }>
}
