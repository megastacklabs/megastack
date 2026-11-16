import { Queue } from "bullmq"
import { Redis } from "ioredis"
// @feature uploads
import { imageJob, type ImageJob } from "./index"
// @end
import { QUEUE, jobId, todoCreatedJob, type TodoCreatedJob } from "./index"

/**
 * Producer side: add jobs. Server code only (a server action, an API route).
 *
 * `maxRetriesPerRequest: null` is required by BullMQ: without it ioredis gives up on a command in the middle of a
 * reconnect and BullMQ reports it as a job error. The connection and the queues are cached on globalThis because
 * Next.js dev rebuilds modules on every hot reload: without that, every reload would leak a Redis client.
 */
const g = globalThis as unknown as { __megastackQueues?: ReturnType<typeof create> }

function create() {
  const url = process.env.REDIS_URL
  if (!url) throw new Error("REDIS_URL is not set. Copy .env.example to .env.")
  const connection = new Redis(url, { maxRetriesPerRequest: null })
  const defaultJobOptions = {
    attempts: 5,
    backoff: { type: "exponential", delay: 2000 },
    // Keep the tail of both sets: enough to debug a failure, not enough to grow without bound.
    // BullMQ's failed set IS the dead-letter queue.
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 1000 },
  } as const
  return {
    todo: new Queue(QUEUE.TODO, { connection, defaultJobOptions }),
    // @feature uploads
    image: new Queue(QUEUE.IMAGE, { connection, defaultJobOptions }),
    // @end
  }
}

export const queues = () => (g.__megastackQueues ??= create())

export async function enqueueTodoCreated(payload: TodoCreatedJob) {
  const job = todoCreatedJob.parse(payload)
  await queues().todo.add("created", job, { jobId: jobId("todo", job.todoId) })
}

// @feature uploads
export async function enqueueImage(payload: ImageJob) {
  const job = imageJob.parse(payload)
  await queues().image.add("resize", job, { jobId: jobId("image", job.mediaId) })
}
// @end
