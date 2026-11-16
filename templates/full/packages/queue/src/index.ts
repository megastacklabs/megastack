import * as z from "zod"

/**
 * WHAT goes through the queues: names and payload shapes. No Redis and no BullMQ here, so the worker, the API and
 * the web all share one definition and a payload that does not match is refused on BOTH ends (the producer parses
 * before adding, the worker parses before running). The producer is in ./producer.
 */
export const QUEUE = {
  TODO: "todo",
  // @feature uploads
  IMAGE: "image",
  // @end
} as const

/** A todo was created. The example job: a worker reacts to something the web or the API did. */
export const todoCreatedJob = z.object({
  todoId: z.guid(),
  // a Better Auth user id is random text, not a uuid
  userId: z.string().min(1).max(64),
  title: z.string(),
})
export type TodoCreatedJob = z.infer<typeof todoCreatedJob>

// @feature uploads
/** An uploaded picture is waiting to be turned into web-sized copies. The row in the `media` table has the rest. */
export const imageJob = z.object({ mediaId: z.guid() })
export type ImageJob = z.infer<typeof imageJob>
// @end

/** One job id per thing, so adding the same job twice (a retry, a double click) never runs it twice. */
export const jobId = (...parts: string[]) => parts.join("-")
