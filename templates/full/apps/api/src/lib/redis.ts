import { Redis } from "ioredis"
import { env } from "./env"

/** Sessions and rate limits live here, so several API copies can run side by side. */
export const redis = new Redis(env.REDIS_URL)

/**
 * "Not more than `max` of this in `windowSeconds`": a fixed window counted in Redis. When Redis cannot be reached this
 * answers `true` (and says so in the log): the limit is a guard against hammering, not a reason to stop working.
 */
export async function underLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    // NX: the window starts at the first count and is never stretched by later ones (and never left without an end)
    const answers = await redis.multi().incr(key).expire(key, windowSeconds, "NX").exec()
    const count = Number(answers?.[0]?.[1])
    if (!Number.isFinite(count)) throw new Error("no answer")
    return count <= max
  } catch (error) {
    console.error("[rate-limit] Redis did not answer, letting it through:", error instanceof Error ? error.message : error)
    return true
  }
}
