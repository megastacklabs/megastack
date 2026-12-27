import * as z from "zod"
import { smtpEnv } from "@workspace/emails"

/** An optional variable: unset OR empty (`NAME=` in .env) means "not configured". */
const optional = z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional())

const envSchema = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  API_URL: z.url(),
  WEB_URL: z.url(),
  PORT: z.coerce.number().int().default(3001),
  // "true" only when a reverse proxy you control sits in front (see lib/client-ip.ts).
  TRUST_PROXY: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  // @feature social
  // A provider switches on only when its pair is set: a missing pair never stops the API.
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  // @end
  // @feature payment
  // iyzico's SANDBOX keys (https://sandbox-merchant.iyzipay.com). Both unset: the shop runs, paying says "unavailable".
  IYZICO_API_KEY: optional,
  IYZICO_SECRET_KEY: optional,
  // the sandbox when unset, so a forgotten line can never move real money
  IYZICO_BASE_URL: z.preprocess((v) => (v === "" ? undefined : v), z.url().optional()),
  // @end
  // @feature demo
  // Told by email when a visitor asks for a demo sign-in. Unset: nobody is.
  DEMO_OWNER_EMAIL: z.preprocess((v) => (v === "" ? undefined : v), z.email().optional()),
  // @end
  ...smtpEnv.shape,
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error("Invalid environment:")
  console.error(z.prettifyError(parsed.error))
  process.exit(1)
}

export const env = parsed.data
