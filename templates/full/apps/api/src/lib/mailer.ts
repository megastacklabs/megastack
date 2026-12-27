import { createMailer, renderLinkEmail } from "@workspace/emails"
// @feature social
import { renderCodeEmail } from "@workspace/emails"
// @end
// @feature demo
import { renderDemoAccounts, type DemoAccountsInput } from "@workspace/emails"
import { demoMuted } from "./demo"
// @end
import { env } from "./env"

const mailer = createMailer(env)

/** The two emails Better Auth asks us to send. The link comes from Better Auth; we only deliver it. */
export async function sendAuthLink(kind: "verify" | "reset", to: string, url: string) {
  // @feature demo
  if (demoMuted(to)) return
  // @end
  const copy =
    kind === "verify"
      ? {
          subject: "Confirm your email address",
          heading: "Confirm your email address",
          body: "Press the button to finish creating your account.",
          button: "Confirm my email",
          ignore: "If you did not sign up, you can ignore this email.",
        }
      : {
          subject: "Reset your password",
          heading: "Reset your password",
          body: "Press the button to choose a new password.",
          button: "Choose a new password",
          ignore: "If you did not ask for this, you can ignore this email. Your password stays as it is.",
        }
  await mailer.send(to, await renderLinkEmail({ ...copy, url }))
}

// @feature social
/** The code email: the 6 digits come from Better Auth's emailOTP plugin. `minutes` must match the plugin's `expiresIn`. */
export async function sendAuthCode(to: string, code: string, minutes: number) {
  // @feature demo
  if (demoMuted(to)) return
  // @end
  await mailer.send(
    to,
    await renderCodeEmail({
      subject: `${code} is your Megastack code`,
      heading: "Confirm your email address",
      body: "Enter this code to finish creating your account.",
      code,
      expires: `The code works for ${minutes} minutes.`,
      ignore: "If you did not sign up, you can ignore this email.",
    })
  )
}
// @end

// @feature demo
/** The sign-ins a demo visitor asked for, in the language they were reading. */
export async function sendDemoAccounts(to: string, input: DemoAccountsInput) {
  await mailer.send(to, await renderDemoAccounts(input))
}

/** Tells the demo's owner that somebody asked. */
export async function sendDemoNotice(owner: string, visitor: string) {
  const note = {
    subject: "Someone asked for your demo",
    heading: "Someone asked for your demo",
    body: `${visitor} asked for a demo sign-in.`,
    button: "Open the demo",
    url: env.WEB_URL,
    ignore: "It was sent to them. You do not have to do anything.",
  }
  await mailer.send(owner, await renderLinkEmail(note))
}
// @end
