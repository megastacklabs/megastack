import { Worker } from "bullmq"
import { Redis } from "ioredis"
// @feature uploads
import type { Job } from "bullmq"
import { markMediaFailed } from "@workspace/db/queries/media"
import { imageJob } from "@workspace/queue"
import { processImage } from "./image"
// @end
import { QUEUE, todoCreatedJob } from "@workspace/queue"
// @feature demo
import { demoResetAllowed } from "@workspace/contracts"
import { resetDemo } from "@workspace/db/demo"
import { DEMO_RESETTING } from "@workspace/queue/demo"
// @end
// @feature payment
import { sweepUnpaid } from "@workspace/db/queries/payments"
import { sendDueRefunds } from "@workspace/db/queries/refunds"
import { iyzicoFromEnv } from "@workspace/payments"
// @end
import { env } from "./env"

/**
 * The worker is its OWN process: CPU-bound work (image resizing) never runs inside the API, where it would block
 * the event loop and make every request wait. It reads jobs from Redis, parses each payload with the SAME
 * Zod schema the producer used, and runs the handler.
 *
 * `maxRetriesPerRequest: null` is required by BullMQ (see packages/queue/src/producer.ts).
 */
const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null })

const workers: Worker[] = [
  // The example job: something the web or the API did, handled in the background.
  new Worker(
    QUEUE.TODO,
    async (job) => {
      const todo = todoCreatedJob.parse(job.data)
      console.log(`[worker] todo created by ${todo.userId}: "${todo.title}"`)
    },
    { connection, concurrency: 5 }
  ),
  // @feature uploads
  new Worker(QUEUE.IMAGE, async (job) => processImage(imageJob.parse(job.data)), { connection, concurrency: 2 }),
  // @end
]

for (const worker of workers) {
  worker.on("completed", (job) => console.log(`[worker] ${worker.name} ${job.id} done`))
  worker.on("failed", (job, error) => {
    console.error(`[worker] ${worker.name} ${job?.id} failed (attempt ${job?.attemptsMade}):`, error.message)
    // @feature uploads
    // Only the LAST attempt gives up: before that BullMQ retries (the original may still be uploading).
    if (worker.name === QUEUE.IMAGE && job && isLastAttempt(job)) {
      const parsed = imageJob.safeParse(job.data)
      if (parsed.success) void markMediaFailed(parsed.data.mediaId).catch(() => {})
    }
    // @end
  })
}

// @feature uploads
function isLastAttempt(job: Job) {
  return job.attemptsMade >= (job.opts.attempts ?? 1)
}
// @end

// @feature demo
// The DEMO SITE only: every hour the data goes back to the start. `demoResetAllowed` wants DEMO_SITE=true AND a database
// called `..._demo`; anywhere else this is never even scheduled. The Redis key lets one worker do it, and keeps a restart
// soon after a reset from wiping twice.
let demoReset: ReturnType<typeof setInterval> | undefined
if (demoResetAllowed(process.env.DEMO_SITE, env.DATABASE_URL)) {
  const reset = async () => {
    if (!(await connection.set("demo-reset", "1", "EX", 55 * 60, "NX"))) return
    try {
      await connection.set(DEMO_RESETTING, "1", "EX", 30 * 60) // the web says "back in a minute"; it ends by itself if this worker dies
      console.log("[worker] demo site: putting the data back to the start")
      await resetDemo()
      console.log("[worker] demo site: done")
    } catch (error) {
      console.error("[worker] the demo reset failed, the next one is in an hour (or when the worker restarts):", error instanceof Error ? error.message : error)
      await connection.del("demo-reset").catch(() => {}) // a restart after the fix must not wait for the lock
    } finally {
      await connection.del(DEMO_RESETTING).catch(() => {})
    }
  }
  void reset()
  demoReset = setInterval(reset, 60 * 60_000)
}
// @end

// @feature payment
// Every minute: ask iyzico about payments whose answer never came, expire orders nobody paid, send the refunds still owed.
// Without the sandbox keys there is nobody to ask: old unpaid orders still expire.
const iyzico = iyzicoFromEnv()
let sweeping = false
const paymentSweep = setInterval(async () => {
  if (sweeping) return // a slow minute does not start a second one on top of itself
  sweeping = true
  try {
    await sweepUnpaid(iyzico)
    if (iyzico) await sendDueRefunds(iyzico)
  } catch (error) {
    console.error("[worker] the payment sweep failed, the next one is in a minute:", error instanceof Error ? error.message : error)
  } finally {
    sweeping = false
  }
}, 60_000)
// @end

console.log(`[worker] listening on: ${workers.map((w) => w.name).join(", ")}`)

// Finish the jobs that are running, then leave: a deploy must not cut a job in half.
async function shutdown(signal: string) {
  console.log(`[worker] ${signal}: draining`)
  // @feature demo
  clearInterval(demoReset)
  // @end
  // @feature payment
  clearInterval(paymentSweep)
  // @end
  await Promise.all(workers.map((w) => w.close()))
  await connection.quit()
  process.exit(0)
}
process.on("SIGINT", () => void shutdown("SIGINT"))
process.on("SIGTERM", () => void shutdown("SIGTERM"))
