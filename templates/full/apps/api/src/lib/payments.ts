import { sendDueRefunds } from "@workspace/db/queries/refunds"
import { iyzicoFromEnv, type Iyzico } from "@workspace/payments"
import { redis } from "./redis"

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

/**
 * "Not more than `max` of this in `windowSeconds`": a fixed window counted in Redis. When Redis cannot be reached this
 * answers `true` (and says so in the log): the limit is a guard against hammering, not a reason to stop shopping.
 */
export async function underLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    // NX: the window starts at the first count and is never stretched by later ones (and never left without an end)
    const answers = await redis.multi().incr(key).expire(key, windowSeconds, "NX").exec()
    const count = Number(answers?.[0]?.[1])
    if (!Number.isFinite(count)) throw new Error("no answer")
    return count <= max
  } catch (error) {
    console.error("[rate-limit] Redis did not answer, letting it through:", error instanceof Error ? error.message : error)
    return true
  }
}
