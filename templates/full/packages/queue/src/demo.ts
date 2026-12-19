import { Redis } from "ioredis"

/** The worker sets this key while the demo site's reset runs; the web shows "back in a minute". Server code only. */
export const DEMO_RESETTING = "demo-resetting"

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
