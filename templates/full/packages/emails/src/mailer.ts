import nodemailer from "nodemailer"
import * as z from "zod"

/**
 * The SMTP settings every sender reads (the API today, a worker later): one schema, so a bad From is refused at start.
 * Nodemailer silently DROPS a From it cannot read an address out of ("Megastack", "no-reply"),
 * so this accepts only `a@b.c` or `Name <a@b.c>`.
 */
const senderAddress = z
  .string()
  .trim()
  .regex(
    /^(?:[^"<>@]+ <[^\s<>@"]+@[^\s<>@"]+\.[^\s<>@"]+>|[^\s<>@"]+@[^\s<>@"]+\.[^\s<>@"]+)$/,
    'an address: "no-reply@example.com" or "Name <no-reply@example.com>"'
  )

export const smtpEnv = z.object({
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int(),
  SMTP_SECURE: z.enum(["true", "false"]).transform((v) => v === "true"),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  SMTP_FROM: senderAddress,
})
export type SmtpEnv = z.infer<typeof smtpEnv>

/** One SMTP transport. Mailpit locally, your provider in production. `send` THROWS when the server refuses. */
export function createMailer(cfg: SmtpEnv) {
  const transport = nodemailer.createTransport({
    host: cfg.SMTP_HOST,
    port: cfg.SMTP_PORT,
    secure: cfg.SMTP_SECURE,
    // Seconds, not Nodemailer's minutes: a stalled mail server must fail a send quickly.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    ...(cfg.SMTP_USER ? { auth: { user: cfg.SMTP_USER, pass: cfg.SMTP_PASS } } : {}),
  })
  return {
    async send(to: string, m: { subject: string; html: string; text: string }) {
      await transport.sendMail({ from: cfg.SMTP_FROM, to, subject: m.subject, html: m.html, text: m.text })
    },
  }
}
