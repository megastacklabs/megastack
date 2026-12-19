import { Hono } from "hono"
import * as z from "zod"
import { declineReason } from "@workspace/contracts"
import { checkPayment, completePayment, startedPaymentOf, type Settled } from "@workspace/db/queries/payments"
import { IyzicoUnreachable } from "@workspace/payments"
import { env } from "../lib/env"
import { gateway } from "../lib/payments"
import { validate } from "../lib/validate"

/** Where the person goes once the bank has sent them back: their order, with what happened when it did not go well. */
function next(done: Settled) {
  if (!done.number) return env.WEB_URL
  // the default language has no prefix in the address (and without i18n there is only the default)
  const prefix = done.locale && done.locale !== "en" ? `/${done.locale}` : ""
  const page = `${env.WEB_URL}${prefix}/orders/${done.number}`
  if (done.outcome === "failed") return `${page}?payment=failed&reason=${declineReason(done.code ?? "")}`
  if (done.outcome === "closed") return `${page}?payment=closed`
  return page
}

/** All that is read from iyzico's notice. */
const notice = z.object({ paymentId: z.union([z.string().max(40), z.number()]).transform(String) })

export const payments = new Hono()
  /**
   * The browser's return from the bank's 3D Secure page: a form posted from another site, so no session is read. It is
   * believed only when iyzico signed it, and the money is taken only here (`completePayment`).
   */
  .post("/iyzico/callback", async (c) => {
    const { iyzico } = gateway
    const back = iyzico?.callback(await c.req.parseBody())
    if (!iyzico || !back) return c.redirect(env.WEB_URL, 303)
    // a failed bank check comes back with no payment id, only the order it was for
    const paymentId = back.paymentId || (back.approved ? null : await startedPaymentOf(back.orderId))
    return c.redirect(next(await completePayment(paymentId ?? "", back.approved, iyzico)), 303)
  })

  /**
   * iyzico's webhook, a second way to hear of a payment. Nothing in it is believed: iyzico is asked (`checkPayment`), so
   * a forged notice does no harm. ponytail: also check X-IYZ-SIGNATURE-V3 once iyzico has switched it on for the account.
   * Anything but 2xx makes iyzico send it again.
   */
  .post("/iyzico/webhook", validate("json", notice), async (c) => {
    const { iyzico } = gateway
    if (!iyzico) return c.json({ ok: false }, 503)
    try {
      await checkPayment(c.req.valid("json").paymentId, iyzico)
    } catch (error) {
      if (!(error instanceof IyzicoUnreachable)) throw error
      console.error("[payment] webhook: iyzico did not answer, it will send the notice again", error.message)
      return c.json({ ok: false }, 503)
    }
    return c.json({ ok: true })
  })
