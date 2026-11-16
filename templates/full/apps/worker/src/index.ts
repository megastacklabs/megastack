import { Worker } from "bullmq"
import { Redis } from "ioredis"
// @feature uploads
import type { Job } from "bullmq"
import { markMediaFailed } from "@workspace/db/queries/media"
import { imageJob } from "@workspace/queue"
import { processImage } from "./image"
// @end
import { QUEUE, todoCreatedJob } from "@workspace/queue"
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

console.log(`[worker] listening on: ${workers.map((w) => w.name).join(", ")}`)

// Finish the jobs that are running, then leave: a deploy must not cut a job in half.
async function shutdown(signal: string) {
  console.log(`[worker] ${signal}: draining`)
  await Promise.all(workers.map((w) => w.close()))
  await connection.quit()
  process.exit(0)
}
process.on("SIGINT", () => void shutdown("SIGINT"))
process.on("SIGTERM", () => void shutdown("SIGTERM"))
