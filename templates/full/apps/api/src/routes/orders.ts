import { Hono } from "hono"
import * as z from "zod"
import { declineReason, ErrorCode, orderRequest, payRequest, type PaymentState } from "@workspace/contracts"
import { createOrder, getMyOrder, listMyOrders, type OrderDetail } from "@workspace/db/queries/orders"
import { addPayment, failOrder, orderToPay, paymentState } from "@workspace/db/queries/payments"
import { IyzicoUnreachable } from "@workspace/payments"
import { clientIp } from "../lib/client-ip"
import { env } from "../lib/env"
import { gateway } from "../lib/payments"
import { underLimit } from "../lib/redis"
import { validate } from "../lib/validate"
import { sessionMiddleware, signedIn, type SessionVars } from "../middleware/session"

const numberParam = z.object({ number: z.coerce.number().int().positive() })

/** What a person is shown of their own order: not their account id, and not the key their form made. */
const shown = ({ userId, checkoutKey, ...order }: OrderDetail) => order

/**
 * Orders, and paying one. The browser sends the card HERE, not to the web server, and it goes straight on to iyzico:
 * it is never stored or logged (do not add a request logger to this app). The answer is the bank's 3D Secure page.
 */
export const orders = new Hono<{ Variables: SessionVars }>()
  .use(sessionMiddleware, signedIn)

  .get("/", async (c) => c.json((await listMyOrders(c.get("user")!.id)).map(({ id, number, status, total, createdAt }) => ({ id, number, status, total, createdAt }))))

  .post("/", validate("json", orderRequest), async (c) => {
    const user = c.get("user")!
    if (!(await underLimit(`order:${user.id}`, 20, 600))) return c.json({ code: ErrorCode.RATE_LIMITED }, 429)
    const made = await createOrder({ userId: user.id, email: user.email, request: c.req.valid("json") })
    return made.ok ? c.json(shown(made.order), 201) : c.json({ code: ErrorCode.ORDER_CLOSED }, 409)
  })

  .get("/:number", validate("param", numberParam), async (c) => {
    const found = await getMyOrder(c.get("user")!.id, c.req.valid("param").number)
    return found ? c.json(shown(found)) : c.json({ code: ErrorCode.NOT_FOUND }, 404)
  })

  // after the bank page the client asks what became of the money, and believes only this
  .get("/:number/payment", validate("param", numberParam), async (c) => {
    const found = await paymentState(c.get("user")!.id, c.req.valid("param").number)
    if (!found) return c.json({ code: ErrorCode.NOT_FOUND }, 404)
    return c.json((found.outcome === "failed" ? { state: found.outcome, reason: declineReason(found.code ?? "") } : { state: found.outcome }) satisfies PaymentState)
  })

  .post("/:number/pay", validate("param", numberParam), validate("json", payRequest), async (c) => {
    const user = c.get("user")!
    // card tries are slowed: a list of stolen numbers must not be tested here
    if (!(await underLimit(`pay:${user.id}`, 10, 600))) return c.json({ code: ErrorCode.RATE_LIMITED }, 429)
    // someone else's order, or one that is paid, failed or expired
    const order = await orderToPay(user.id, c.req.valid("param").number)
    if (!order) return c.json({ code: ErrorCode.ORDER_CLOSED }, 404)
    const { iyzico } = gateway
    if (!iyzico) return c.json({ code: ErrorCode.PAYMENT_UNAVAILABLE }, 503)

    try {
      const started = await iyzico.start({
        orderId: order.id,
        amount: order.total,
        locale: order.locale === "tr" ? "tr" : "en",
        callbackUrl: `${env.API_URL}/api/v1/payments/iyzico/callback`,
        card: c.req.valid("json").card,
        buyer: { id: user.id, firstName: order.firstName, lastName: order.lastName, email: order.email, phone: order.phone, address: order.address, city: order.city, ip: clientIp(c) ?? undefined },
        // the lines add up to the total: iyzico checks that
        items: order.items.map((item) => ({ id: item.id, name: item.name, price: item.lineTotal })),
      })
      if (!started.ok) {
        console.warn("[payment] refused before the bank page", { order: order.number, code: started.code, reason: started.reason })
        await failOrder(order.id)
        return c.json({ code: declineReason(started.code) }, 422)
      }
      await addPayment(order.id, started.paymentId, order.total)
      return c.json({ html: started.html })
    } catch (error) {
      if (!(error instanceof IyzicoUnreachable)) throw error
      console.error("[payment] no answer at the start", { order: order.number, message: error.message })
      return c.json({ code: ErrorCode.PAYMENT_UNAVAILABLE }, 503)
    }
  })
