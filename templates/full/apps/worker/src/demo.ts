import type { Redis } from "ioredis"
import { demoResetAllowed } from "@workspace/contracts"
import { endExpiredDemoAccounts, resetDemo, seedDemo } from "@workspace/db/demo"
import { DEMO_RESETTING, forgetSignIns } from "@workspace/queue/demo"
// @feature uploads
import { removeFiles } from "./image"
// @end

const why = (error: unknown) => (error instanceof Error ? error.message : error)

/**
 * The DEMO SITE only: every hour the data goes back to the start, and every minute a visitor's sign-in whose time is up
 * is ended. `demoResetAllowed` wants DEMO_SITE=true AND a database called `..._demo`; anywhere else nothing is scheduled.
 * Returns what stops the timers.
 */
export function startDemo(connection: Redis, databaseUrl: string) {
  if (!demoResetAllowed(process.env.DEMO_SITE, databaseUrl)) return () => {}

  const reset = async () => {
    // the Redis key lets one worker do it, and keeps a restart soon after a reset from wiping twice
    if (!(await connection.set("demo-reset", "1", "EX", 55 * 60, "NX"))) return
    // @feature uploads
    let files: string[] = []
    // @end
    try {
      await connection.set(DEMO_RESETTING, "1", "EX", 30 * 60) // the web says "back in a minute"; it ends by itself if this worker dies
      console.log("[worker] demo site: putting the data back to the start")
      await resetDemo(async (gone) => {
        // @feature uploads
        files = gone.files
        // @end
        await forgetSignIns(connection, gone.signedOut)
        await seedDemo()
      })
      console.log("[worker] demo site: done")
    } catch (error) {
      console.error("[worker] the demo reset failed, the next one is in an hour (or when the worker restarts):", why(error))
      await connection.del("demo-reset").catch(() => {}) // a restart after the fix must not wait for the lock
    } finally {
      await connection.del(DEMO_RESETTING).catch(() => {})
    }
    // @feature uploads
    // after the site is open again: slow storage must not keep visitors waiting
    await removeFiles(files)
    // @end
  }

  const expire = async () => {
    try {
      await forgetSignIns(connection, await endExpiredDemoAccounts())
    } catch (error) {
      console.error("[worker] ending the demo sign-ins that ran out failed, trying again in a minute:", why(error))
    }
  }

  void reset()
  const timers = [setInterval(reset, 60 * 60_000), setInterval(expire, 60_000)]
  return () => timers.forEach(clearInterval)
}
