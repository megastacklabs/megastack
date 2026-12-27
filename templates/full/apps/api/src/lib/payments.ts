import { sendDueRefunds } from "@workspace/db/queries/refunds"
import { iyzicoFromEnv, type Iyzico } from "@workspace/payments"

/**
 * The shop's iyzico, or null without keys (then nothing can be paid). Only the API and the worker hold the keys. It sits
 * in an object, read on every request, so a test can hand in one that talks to a fake iyzico.
 */
export const gateway: { iyzico: Iyzico | null } = { iyzico: iyzicoFromEnv() }

/** The money owed on an order, sent at once. What cannot be sent now, the worker's sweep sends. */
export async function refundNow(orderId: string) {
  if (!gateway.iyzico) return
  try {
    await sendDueRefunds(gateway.iyzico, orderId)
  } catch (error) {
    console.error("[refund] not sent now, the sweep will", error instanceof Error ? error.message : error)
  }
}
