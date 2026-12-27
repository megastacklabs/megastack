import { Redis } from "ioredis"

/** The worker sets this key while the demo site's reset runs; the web shows "back in a minute". Server code only. */
export const DEMO_RESETTING = "demo-resetting"

/**
 * Takes removed sign-ins out of Redis, by exact key. Better Auth reads a sign-in from there BEFORE the database, so a
 * removed one would otherwise keep working. The prefix is the one in the API's `lib/auth.ts`.
 */
export async function forgetSignIns(redis: Redis, signedOut: { userId: string; token: string }[]) {
  const keys = signedOut.flatMap(({ userId, token }) => [`megastack:auth:${token}`, `megastack:auth:active-sessions-${userId}`])
  if (keys.length) await redis.del(...keys)
}

/**
 * Its own connection, not BullMQ's: that one waits forever for Redis, and a page must not hang with it.
 * Cached on globalThis because Next.js dev rebuilds modules on every hot reload.
 */
const g = globalThis as unknown as { __megastackDemo?: Redis }

function connection() {
  if (g.__megastackDemo) return g.__megastackDemo
  const url = process.env.REDIS_URL
  if (!url) throw new Error("REDIS_URL is not set. Copy .env.example to .env.")
  return (g.__megastackDemo = new Redis(url, { maxRetriesPerRequest: 1, connectTimeout: 2000 }))
}

/** Is the reset running now? Redis not answering means no: the demo must stay up. */
export const demoResetting = () =>
  connection()
    .exists(DEMO_RESETTING)
    .then(Boolean, () => false)
