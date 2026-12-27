import { Hono } from "hono"
import { cardInfoRequest, ErrorCode } from "@workspace/contracts"
import { IyzicoUnreachable } from "@workspace/payments"
import { gateway } from "../lib/payments"
import { underLimit } from "../lib/redis"
import { validate } from "../lib/validate"
import { sessionMiddleware, signedIn, type SessionVars } from "../middleware/session"

/** What a card's first digits say (its bank, family and scheme), for the picture above the card form. */
export const cards = new Hono<{ Variables: SessionVars }>()
  .use(sessionMiddleware, signedIn)

  // only the first 6 or 8 digits come here: a whole number is refused by the schema, so it can never be logged or passed on
  .post("/info", validate("json", cardInfoRequest), async (c) => {
    const { iyzico } = gateway
    if (!iyzico) return c.json({ code: ErrorCode.PAYMENT_UNAVAILABLE }, 503)
    // nobody types thirty cards in ten minutes
    if (!(await underLimit(`card:${c.get("user")!.id}`, 30, 600))) return c.json({ code: ErrorCode.RATE_LIMITED }, 429)
    try {
      return c.json(await iyzico.cardInfo(c.req.valid("json").bin))
    } catch (error) {
      if (!(error instanceof IyzicoUnreachable)) throw error
      console.warn("[card] nothing known about a card", error.message)
      return c.json({ code: ErrorCode.PAYMENT_UNAVAILABLE }, 503)
    }
  })
