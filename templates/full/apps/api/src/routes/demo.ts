import { createHash, randomBytes, randomInt } from "node:crypto"
import { Hono } from "hono"
import { DEMO_ACCOUNT_MINUTES, DEMO_VISITOR_DOMAIN, ErrorCode, demoAccountInput } from "@workspace/contracts"
import { removeDemoAccounts, saveDemoLogin } from "@workspace/db/demo"
import { auth } from "../lib/auth"
import { clientIp } from "../lib/client-ip"
import { demoSite } from "../lib/demo"
import { env } from "../lib/env"
import { sendDemoAccounts, sendDemoNotice } from "../lib/mailer"
import { underLimit } from "../lib/redis"
import { validate } from "../lib/validate"

/** Letters and digits nobody mistakes for each other. */
const CHARS = "abcdefghjkmnpqrstuvwxyz23456789"
const newPassword = () => Array.from({ length: 12 }, () => CHARS[randomInt(CHARS.length)]).join("")

export const demo = new Hono()
  // a demo site only: anywhere else this door does not exist
  .use("*", async (c, next) => (demoSite() ? next() : c.json({ code: ErrorCode.NOT_FOUND }, 404)))

  /** The phone asks this to know whether it talks to a demo. */
  .get("/", (c) => c.json({ minutes: DEMO_ACCOUNT_MINUTES }))

  /**
   * A visitor gets a sign-in of their own, by email. The accounts carry invented addresses: the visitor's own is used to
   * send the mail and is stored nowhere.
   */
  .post("/accounts", validate("json", demoAccountInput), async (c) => {
    const { email, locale } = c.req.valid("json")
    // It sends mail to an address a stranger typed, so it is capped. The narrowest first: one refused visitor does not
    // use up everybody's day.
    for (const [key, max, seconds] of [
      [`ip:${clientIp(c) ?? "unknown"}`, 5, 3600],
      [`email:${createHash("sha256").update(email).digest("hex")}`, 3, 24 * 3600],
      ["all", 50, 24 * 3600],
    ] as const)
      if (!(await underLimit(`demo-account:${key}`, max, seconds))) return c.json({ code: ErrorCode.RATE_LIMITED }, 429)

    const tag = randomBytes(5).toString("hex")
    const accounts = [
      { role: "user", name: "Demo visitor", email: `user-${tag}${DEMO_VISITOR_DOMAIN}`, password: newPassword() },
      // @feature roles
      { role: "admin", name: "Demo visitor admin", email: `admin-${tag}${DEMO_VISITOR_DOMAIN}`, password: newPassword() },
      // @end
    ]
    const { password: hasher } = await auth.$context
    const made: string[] = []
    try {
      for (const account of accounts) made.push(await saveDemoLogin(account, await hasher.hash(account.password)))
      let path = "/login"
      // @feature i18n
      if (locale !== "en") path = `/${locale}/login`
      // @end
      await sendDemoAccounts(email, { locale, accounts, url: new URL(path, env.WEB_URL).href, minutes: DEMO_ACCOUNT_MINUTES })
    } catch (error) {
      // nobody has these passwords: the accounts would only sit there
      await removeDemoAccounts(made)
      console.error("[demo] the sign-in could not be sent", error instanceof Error ? error.message : error)
      return c.json({ code: ErrorCode.MAIL_FAILED }, 502)
    }

    // the visitor has their mail: a failure here is only logged
    if (env.DEMO_OWNER_EMAIL)
      await sendDemoNotice(env.DEMO_OWNER_EMAIL, email).catch((error: unknown) =>
        console.error("[demo] the owner was not told", error instanceof Error ? error.message : error)
      )
    return c.json({ ok: true })
  })
