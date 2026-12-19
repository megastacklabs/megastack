import type { Page } from "@playwright/test"

/** The account the whole run uses (made in playwright.config.ts). */
export const account = { name: "E2E Tester", email: process.env.E2E_EMAIL!, password: process.env.E2E_PASSWORD! }

/**
 * Mailpit catches every email the app sends in development (docker compose, port 8025). Services somewhere else (a homelab)?
 * Set E2E_MAILPIT_URL to the address of Mailpit's web page, for example https://mailpit.home.lan
 */
const MAILPIT = (process.env.E2E_MAILPIT_URL ?? "http://localhost:8025").replace(/\/+$/, "")

type Mail = { subject: string; text: string }

/** The newest email sent to `to`. The API may send it a moment after the sign-up button, so this waits for it. */
async function emailTo(to: string): Promise<Mail> {
  for (let tries = 0; tries < 40; tries++) {
    const { messages } = (await (await fetch(`${MAILPIT}/api/v1/messages?limit=200`)).json()) as {
      messages: { ID: string; Subject: string; To: { Address: string }[] }[]
    }
    const found = messages.find((m) => m.To.some((t) => t.Address === to)) // newest first
    if (found) {
      const { Text } = (await (await fetch(`${MAILPIT}/api/v1/message/${found.ID}`)).json()) as { Text: string }
      return { subject: found.Subject, text: Text }
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`No email for ${to} in Mailpit (${MAILPIT}) after 20 seconds. Are the Docker services up (pnpm first-run) and the API running? Or did the run before this one use up the sign-up limit (5 new accounts in 10 minutes from one address, set in apps/api/src/lib/auth.ts)? Then wait a few minutes.`)
}

/** Does what the email asks: presses its link, or types its 6-digit code. Either way the person ends up signed in on /dashboard. */
export async function confirmEmail(page: Page, to: string) {
  const mail = await emailTo(to)
  const link = mail.text.match(/https?:\/\/\S*verify-email\?\S+/)?.[0]
  if (link) {
    await page.goto(link)
    return
  }
  // @feature social
  const code = mail.subject.match(/\b\d{6}\b/)?.[0]
  if (code) {
    await page.getByLabel("Code from the email").fill(code) // the last digit sends it
    return
  }
  // @end
  throw new Error(`The email to ${to} has no confirmation link and no code:\n${mail.text}`)
}
