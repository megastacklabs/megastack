import { randomUUID } from "node:crypto"
import { DEMO_ITEMS, type OrderRequest, type PaymentProvider, type PaymentResult } from "@workspace/contracts"
import { createOrder } from "../src/queries/orders"
import { makeUser } from "./helpers"

export const buyer = { firstName: "Ayşe", lastName: "Yılmaz", phone: "05321234567", city: "İstanbul", address: "Moda Caddesi 1, daire 3" }

/** A person who orders: their account and an order for them (two of the first item, unless told otherwise). */
export async function place(userId?: string, items: OrderRequest["items"] = [{ id: DEMO_ITEMS[0].id, qty: 2 }], checkoutKey = randomUUID()) {
  const id = userId ?? (await makeUser())
  const made = await createOrder({ userId: id, email: `${id}@example.com`, request: { checkoutKey, items, buyer, locale: "en" } })
  if (!made.ok) throw new Error(made.error)
  return made.order
}

/**
 * A stand-in for iyzico. `complete` and `lookup` answer with a state (a paid one is for the order's own amount, in
 * full); `refund` is what it does with a refund; `report` is what it says it has done, by our own references.
 */
export function bank(
  answer: {
    complete?: PaymentResult["state"] | "unreachable" | "wrong-amount" | "wrong-order"
    lookup?: PaymentResult["state"] | "unreachable"
    refund?: "ok" | "refused" | "silent"
    report?: (sent: { ref: string }[]) => { all: boolean; refs: string[]; unclear?: string[] } | "silent"
  } = {}
) {
  const calls = { complete: 0, lookup: 0 }
  const sent: { transactionId: string; amount: string; ref: string }[] = []
  const orders = new Map<string, { orderId: string; amount: string }>()
  const result = (state: PaymentResult["state"] | "unreachable" | "wrong-amount" | "wrong-order", paymentId: string): PaymentResult => {
    if (state === "unreachable") throw new Error("no answer")
    if (state === "failed") return { state, code: "10051" }
    if (state === "review" || state === "open" || state === "approved") return { state }
    const known = orders.get(paymentId)!
    return { state: "paid", paymentId, orderId: state === "wrong-order" ? randomUUID() : known.orderId, amount: state === "wrong-amount" ? "1.00" : known.amount, items: [{ itemId: "x", transactionId: "t", amount: known.amount }] }
  }
  const provider: PaymentProvider = {
    complete: async (input) => {
      calls.complete++
      orders.set(input.paymentId, input)
      return result(answer.complete ?? "paid", input.paymentId)
    },
    lookup: async (paymentId) => {
      calls.lookup++
      return result(answer.lookup ?? "paid", paymentId)
    },
    refund: async (input) => {
      sent.push(input)
      if (answer.refund === "silent") throw new Error("no answer")
      return answer.refund === "refused" ? { ok: false, code: "5000" } : { ok: true }
    },
    refunded: async () => {
      const said = (answer.report ?? (() => ({ all: false, refs: [] })))(sent)
      if (said === "silent") throw new Error("no answer")
      return said
    },
  }
  return { provider, calls, sent, orders }
}
