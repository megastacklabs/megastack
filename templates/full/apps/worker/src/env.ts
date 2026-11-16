import * as z from "zod"

const envSchema = z.object({
  // @workspace/db reads DATABASE_URL itself; checking it here makes a missing one fail with a clear message at start.
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  // @feature uploads
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  // The address the BROWSER uses (S3_ENDPOINT) can differ from the one this process uses inside a Docker network.
  S3_ENDPOINT: z.url(),
  S3_INTERNAL_ENDPOINT: z.preprocess((v) => (v === "" ? undefined : v), z.url().optional()),
  // @end
})

const parsed = envSchema.safeParse(process.env)
if (!parsed.success) {
  console.error("Invalid environment:")
  console.error(z.prettifyError(parsed.error))
  process.exit(1)
}

export const env = parsed.data
